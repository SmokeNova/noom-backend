import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'noom:rate-limit';

/** What the limit counts against. */
export type RateLimitScope =
  /** Per signed-in user, falling back to IP for anonymous callers. */
  | 'user'
  /** Per client IP, read from the trusted proxy headers. */
  | 'ip'
  /**
   * Per signed-in user and route resource, used for transcript generation.
   *
   * The caller is a known owner spending the project's shared AI allowance, so
   * the account—not its current IP—is the identity that must keep the budget.
   * An IP key would let one account reset its limit by changing networks and
   * would make unrelated users behind one office or campus NAT punish each
   * other. The resource suffix also prevents work on one video from consuming
   * the route allowance for every other video the owner has.
   */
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
