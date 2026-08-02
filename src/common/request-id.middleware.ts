import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Assigns (or adopts) a request id and echoes it on the response.
 *
 * This is Express middleware rather than part of `LoggingInterceptor` on
 * purpose: a request for an unmatched route is rejected by Nest's router
 * *before* the interceptor chain runs, so a 404 would otherwise come back with
 * no id — and "the link 404s" is exactly the report you want to be able to trace.
 *
 * An inbound id is preserved so the web app can correlate its own logs with ours.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const provided = Array.isArray(incoming) ? incoming[0] : incoming;
  const requestId = provided?.trim() || randomUUID();

  req.headers[REQUEST_ID_HEADER] = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}

export function getRequestId(req: Request): string | undefined {
  const value = req.headers[REQUEST_ID_HEADER];
  return Array.isArray(value) ? value[0] : value;
}
