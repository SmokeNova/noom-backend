import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'noom:rate-limit';

/** What the limit counts against. */
export type RateLimitScope =
  /** Per signed-in user, falling back to IP for anonymous callers. */
  | 'user'
  /** Per client IP, read from the trusted proxy headers. */
  | 'ip'
  /** Per signed-in user and route resource, used for transcript generation. */
  | 'user+resource';

export interface RateLimitOptions {
  limit: number;
  windowSec: number;
  scope?: RateLimitScope;
  /** Route param folded into a `user+resource` key. Defaults to `id`. */
  resourceParam?: string;
}

/** Declares a route-specific in-process sliding-window limit. */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
