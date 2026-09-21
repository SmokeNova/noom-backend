import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { REQUEST_USER_KEY } from '../../auth/auth.constants';
import type { SessionUser } from '../../auth/auth.service';
import { ErrorReporter } from '../observability/error-reporter';
import { sanitizeUrl } from '../observability/sentry-privacy';

export interface ErrorBody {
  statusCode: number;
  /** Stable machine-readable code the frontend can branch on. */
  error: string;
  message: string;
  /**
   * Field-level detail, present only on a validation failure.
   *
   * `path` is dotted (`title`, `parts[0].etag`) and empty-string means the
   * body itself — which is where an unrecognised key lands, since it belongs to
   * no field. Never the *value* that was rejected: `code` and `message` come
   * from our own schemas, so sensitive input is never echoed into logs.
   */
  details?: { path: string; code: string; message: string }[];
  requestId?: string;
}

/**
 * How many issues go in the `message`. The full set is always in `details`; this
 * is the sentence a human reads first, and past three it stops being one.
 */
const MESSAGE_ISSUE_LIMIT = 3;

/** Capacity and kill-switch responses are product states, not application defects. */
const EXPECTED_OPERATIONAL_ERRORS = new Set([
  'ai_busy',
  'ai_disabled',
  'maintenance_mode',
  'storage_full',
  'storage_paused',
  'upstream_timeout',
  'upstream_unreachable',
]);

/** A zod issue, as far as this file needs to care. */
interface ZodIssueLike {
  path?: unknown[];
  code?: string;
  message?: string;
}

/**
 * Maps everything to a safe JSON body. Anything that is not an `HttpException`
 * becomes a flat 500 with no detail — stack traces and driver messages go to the
 * log and to Sentry, never to the client (§15.1, "Error leakage").
 */
@Injectable()
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly errors: ErrorReporter = new ErrorReporter()) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = res.getHeader('x-request-id');

    const body = this.toErrorBody(exception);
    if (typeof requestId === 'string') body.requestId = requestId;
    const route = routeOf(req);

    const expectedOperationalError = EXPECTED_OPERATIONAL_ERRORS.has(body.error);

    if (body.statusCode >= 500 && !expectedOperationalError) {
      /**
       * **Reported here, and only here.** A global filter is the end of the
       * line: Nest hands the exception to it and never re-throws, so nothing
       * downstream — including `SentryGlobalFilter`, if it were also installed —
       * ever sees it. Before this line the docblock above was aspirational and
       * Sentry received nothing at all from a 500.
       *
       * Deliberately **not** `@SentryExceptionCaptured()`, which reports every
       * exception this filter catches. Ordinary 4xx refusals and named
       * capacity/kill-switch responses are the system doing what it was built
       * to do. A monitor that pages on those is one people learn to ignore.
       *
       * No DSN means the SDK no-ops, so this costs nothing in development or in
       * the test suite.
       */
      const user = Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined;
      this.errors.capture(exception, {
        feature: 'http',
        operation: 'request',
        requestId: typeof requestId === 'string' ? requestId : undefined,
        userId: user?.id,
        status: body.statusCode,
        code: body.error,
        route: `${req.method} ${route}`,
      });
    } else {
      this.logger.warn(`${req.method} ${route} -> ${body.statusCode} ${body.error}`);
    }

    res.status(body.statusCode).json(body);
  }

  private toErrorBody(exception: unknown): ErrorBody {
    if (!(exception instanceof HttpException)) {
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: 'internal_error',
        message: 'Something went wrong',
      };
    }

    const statusCode = exception.getStatus();
    const response = exception.getResponse();

    if (typeof response === 'string') {
      return { statusCode, error: slugify(exception.name), message: response };
    }

    const payload = response as Partial<ErrorBody> & {
      message?: string | string[];
      /** `ZodValidationException` puts the issue list here. */
      errors?: unknown;
    };

    const body: ErrorBody = {
      statusCode,
      /**
       * Only honour an explicitly thrown code. Nest's built-in exceptions put
       * human-readable status text in `error` ("Not Found"), which is exactly
       * what a client should not be branching on — so anything that isn't
       * already a machine code gets re-derived from the exception name.
       */
      error: isMachineCode(payload.error) ? payload.error : slugify(exception.name),
      message: Array.isArray(payload.message)
        ? payload.message.join('; ')
        : (payload.message ?? exception.message),
    };

    /**
     * Say which field, and why.
     *
     * `nestjs-zod` throws a `ZodValidationException` whose response is
     * `{ message: 'Validation failed', errors: ZodIssue[] }`, and this filter
     * used to keep the first half and drop the second — so every rejected body
     * in the whole API came back as the same four words with nothing to act on.
     * This failure mode has already cost real debugging time: a client sent a
     * field the deployed schema did not know, it was correctly refused as an
     * unrecognised key, and without these details the response said only
     * "Validation failed", which is indistinguishable from a bad uuid, a missing
     * title or a duration over the cap.
     *
     * Only for 4xx. A `ZodSerializationException` is a 500 — our *response*
     * failed our own schema — and the shape of an internal DTO is not something
     * a client is owed (§15.1).
     */
    const issues = statusCode < 500 ? toZodIssues(payload.errors) : null;
    if (issues?.length) {
      body.details = issues.map((issue) => ({
        path: pathOf(issue.path),
        code: typeof issue.code === 'string' ? issue.code : 'invalid',
        message: typeof issue.message === 'string' ? issue.message : 'Invalid value',
      }));
      body.message = summarise(body.details);
    }

    return body;
  }
}

function routeOf(req: Request): string {
  const configured = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof configured === 'string') return `${req.baseUrl ?? ''}${configured}`;
  return sanitizeUrl(req.originalUrl ?? req.url) ?? '/unknown';
}

function toZodIssues(errors: unknown): ZodIssueLike[] | null {
  if (!Array.isArray(errors)) return null;
  return errors.filter(
    (issue): issue is ZodIssueLike => typeof issue === 'object' && issue !== null,
  );
}

/** `['parts', 0, 'etag']` -> `parts[0].etag`; `[]` -> `''`, meaning the body. */
function pathOf(path: unknown[] | undefined): string {
  if (!Array.isArray(path)) return '';
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === 'number') return `${acc}[${segment}]`;
    return acc ? `${acc}.${String(segment)}` : String(segment);
  }, '');
}

/**
 * One sentence naming the fields that failed. `details` still carries all of
 * them — this is only what shows up in a toast and in the log line.
 */
function summarise(details: { path: string; message: string }[]): string {
  const shown = details
    .slice(0, MESSAGE_ISSUE_LIMIT)
    .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
    .join('; ');
  const rest = details.length - MESSAGE_ISSUE_LIMIT;
  return rest > 0 ? `${shown} (and ${rest} more)` : shown;
}

function isMachineCode(value: string | undefined): value is string {
  return value !== undefined && /^[a-z][a-z0-9_]*$/.test(value);
}

/** `NotFoundException` -> `not_found`, so clients branch on a stable string. */
function slugify(exceptionName: string): string {
  return exceptionName
    .replace(/Exception$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
}
