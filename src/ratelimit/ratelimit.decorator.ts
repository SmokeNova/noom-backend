import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'noom:rate-limit';

/** What the limit counts against. Picking the wrong one is the usual bug here. */
export type RateLimitScope =
  /** Per signed-in user. Falls back to IP for anonymous callers. */
  | 'user'
  /** Per client IP, read from `x-real-ip` / `x-forwarded-for` via the proxy. */
  | 'ip'
  /** Per IP **and** the first route param — e.g. password attempts on one video. */
  | 'ip+resource';

export interface RateLimitOptions {
  /** Requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
  scope?: RateLimitScope;
  /** Route param to fold into an `ip+resource` key. Defaults to `id`. */
  resourceParam?: string;
}

/**
 * Declares the limit for a route. The numbers live at the call site because the
 * table in §14.2 is per-route by design — there is no sensible global default
 * that fits both `POST /comments` and `POST /videos/:id/password`.
 */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
