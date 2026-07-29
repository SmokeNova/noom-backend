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

export interface ErrorBody {
  statusCode: number;
  /** Stable machine-readable code the frontend can branch on. */
  error: string;
  message: string;
  requestId?: string;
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

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = res.getHeader('x-request-id');

    const body = this.toErrorBody(exception);
    if (typeof requestId === 'string') body.requestId = requestId;

    if (body.statusCode >= 500) {
      this.logger.error(
        `${req.method} ${req.url} -> ${body.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(`${req.method} ${req.url} -> ${body.statusCode} ${body.error}`);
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

    const payload = response as Partial<ErrorBody> & { message?: string | string[] };
    return {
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
  }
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
