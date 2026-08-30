import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { scrubText } from './sentry-privacy';

export type ErrorLevel = 'error' | 'warning';

export interface ErrorContext {
  /** Low-cardinality product area, for example `upload` or `transcripts`. */
  feature: string;
  /** Stable operation name, never a URL or user-supplied value. */
  operation: string;
  level?: ErrorLevel;
  requestId?: string;
  userId?: string;
  resourceId?: string;
  status?: number;
  code?: string;
  route?: string;
  expected?: boolean;
}

const reportedObjects = new WeakSet<object>();

/**
 * The one path for handled failures.
 *
 * Unhandled request exceptions still end in `AllExceptionsFilter`, which calls
 * this class too. The WeakSet prevents a handled exception that is re-thrown
 * from becoming a second Sentry event at the HTTP boundary.
 */
@Injectable()
export class ErrorReporter {
  private readonly logger = new Logger(ErrorReporter.name);

  capture(error: unknown, context: ErrorContext): string | undefined {
    if (context.expected || isAbort(error)) return undefined;
    if (typeof error === 'object' && error !== null) {
      if (reportedObjects.has(error)) return undefined;
      reportedObjects.add(error);
    }

    const exception = error instanceof Error ? error : new Error('A non-Error value was thrown');
    this.logException(exception, context);

    return Sentry.captureException(exception, captureContext(context));
  }

  captureMessage(message: string, context: ErrorContext): string | undefined {
    if (context.expected) return undefined;

    const safeMessage = scrubText(message) ?? 'Operational failure';
    this.logMessage(safeMessage, context);
    return Sentry.captureMessage(safeMessage, captureContext(context));
  }

  private logException(error: Error, context: ErrorContext): void {
    const detail = scrubText(error.stack ?? error.message) ?? error.name;
    this.logger[context.level === 'warning' ? 'warn' : 'error'](
      `${label(context)} failed${context.requestId ? ` (request ${context.requestId})` : ''}`,
      detail,
    );
  }

  private logMessage(message: string, context: ErrorContext): void {
    this.logger[context.level === 'warning' ? 'warn' : 'error'](`${label(context)}: ${message}`);
  }
}

const standaloneReporter = new ErrorReporter();

/** For factories and hooks that are intentionally outside Nest's DI graph. */
export function reportError(error: unknown, context: ErrorContext): string | undefined {
  return standaloneReporter.capture(error, context);
}

function captureContext(context: ErrorContext): Sentry.CaptureContext {
  const details = {
    operation: clean(context.operation),
    requestId: clean(context.requestId),
    resourceId: clean(context.resourceId),
    status: context.status,
    code: clean(context.code),
    route: clean(context.route),
  };

  return {
    level: context.level ?? 'error',
    tags: {
      feature: clean(context.feature) ?? 'unknown',
      operation: clean(context.operation) ?? 'unknown',
      ...(context.code ? { code: clean(context.code) } : {}),
    },
    contexts: { failure: details },
    ...(context.userId ? { user: { id: clean(context.userId) } } : {}),
  };
}

function label(context: ErrorContext): string {
  return `${clean(context.feature) ?? 'unknown'}.${clean(context.operation) ?? 'unknown'}`;
}

function clean(value: string | undefined): string | undefined {
  return scrubText(value)?.slice(0, 160);
}

function isAbort(error: unknown): boolean {
  return (
    error instanceof Error && (error.name === 'AbortError' || error.name === 'UploadCancelledError')
  );
}
