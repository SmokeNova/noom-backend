import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'noom:rate-limit';

/** What the limit counts against. Picking the wrong one is the usual bug here. */
export type RateLimitScope =
  /** Per signed-in user. Falls back to IP for anonymous callers. */
  | 'user'
  /** Per client IP, read from `x-real-ip` / `x-forwarded-for` via the proxy. */
  | 'ip'
  /** Per IP **and** the first route param — e.g. password attempts on one video. */
  | 'ip+resource'
  /**
   * Per signed-in user **and** a route param — e.g. §13.4's "5 transcript
   * generations per video per hour".
   *
   * Not the same control as `ip+resource`, and the difference decides which one
   * a route wants. `ip+resource` bounds *guessing at a resource* by whoever can
   * reach it, which is why the password gate uses it: the attacker is
   * unauthenticated, so an account is not a thing to count against. This one
   * bounds *an owner spending a shared budget* — the caller is known, and the
   * cost being limited (a call against a daily AI quota) is the project's, not
   * theirs. Limiting that by IP would let one user with a phone hotspot spend it
   * repeatedly, and would punish two users behind one office NAT for each other.
   */
  | 'user+resource';

export interface RateLimitOptions {
  /** Requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
  scope?: RateLimitScope;
  /** Route param folded into an `ip+resource` or `user+resource` key. Defaults to `id`. */
  resourceParam?: string;
}

/**
 * Declares the limit for a route. The numbers live at the call site because the
 * table in §14.2 is per-route by design — there is no sensible global default
 * that fits both `POST /comments` and `POST /videos/:id/password`.
 */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
