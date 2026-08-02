import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { REQUEST_USER_KEY } from '../../auth/auth.constants';
import type { SessionUser } from '../../auth/auth.service';
import { getRequestId } from '../request-id.middleware';

/**
 * One structured line per request: `{ requestId, userId, route, durationMs,
 * status }` (§15.2).
 *
 * JSON rather than prose because the destination is a log aggregator, not a
 * human tail. The id itself is assigned upstream by `requestIdMiddleware`, which
 * runs early enough to also cover router-level 404s.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Request');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const requestId = getRequestId(req) ?? null;

    const startedAt = Date.now();
    const log = (status: number) => {
      // Resolved by a guard partway through, so read it at the end, not the start.
      const user = Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined;
      this.logger.log(
        JSON.stringify({
          requestId,
          userId: user?.id ?? null,
          route: `${req.method} ${req.originalUrl ?? req.url}`,
          durationMs: Date.now() - startedAt,
          status,
        }),
      );
    };

    return next.handle().pipe(
      tap({
        next: () => log(res.statusCode),
        // The exception filter sets the real status after this runs, so read it
        // off the exception instead of trusting `res.statusCode` here.
        error: (error: unknown) => log(statusOf(error)),
      }),
    );
  }
}

function statusOf(error: unknown): number {
  return error instanceof HttpException ? error.getStatus() : 500;
}
