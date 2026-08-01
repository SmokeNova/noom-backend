import { Injectable, type OnModuleDestroy } from '@nestjs/common';

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix ms at which the window resets. */
  reset: number;
}

interface Window {
  /** Unix ms of each counted request, oldest first. */
  hits: number[];
  /** Unix ms after which this entry is dead weight the sweeper may drop. */
  expiresAt: number;
}

/** Dead entries are cleared on a timer as well as on access, so an idle key
 *  that is never touched again still gets collected. */
const SWEEP_INTERVAL_MS = 60_000;

/**
 * Hard ceiling on tracked identifiers, because the instance has 512 MB.
 *
 * IP-scoped keys are attacker-controlled: anything behind a pool of source
 * addresses can mint a new key per request. At ~100 bytes an entry this cap
 * costs a couple of MB, and hitting it evicts rather than crashes.
 */
const MAX_TRACKED_KEYS = 20_000;

/**
 * Sliding-window rate limiting, in process memory.
 *
 * ── Why this is not Redis anymore (§14.2) ───────────────────────────────────
 *
 * It used to be Upstash, and for a serverless deployment it had to be:
 * invocations share no memory, so an in-process counter reset on every cold
 * start and was a backstop at best. On Render the API is a single long-lived
 * process — the same assumption `@nestjs/schedule` already relies on for the
 * jobs in §15.3 — so a `Map` in this process *is* the global view. The network
 * hop was buying consistency that a one-instance deployment already has.
 *
 * Removing it drops an account, two env vars, two dependencies, and an HTTP
 * round trip from the front of every rate-limited request — which on the free
 * plan meant sign-in paid a call to Upstash before it did any work.
 *
 * **This is correct only while the service runs as one instance.** Render's free
 * plan cannot scale past one, so the constraint is enforced by the platform
 * rather than by discipline. Scaling out re-splits the counters and this has to
 * go back to a shared store — see the same warning on the scheduler.
 *
 * ── What it costs ───────────────────────────────────────────────────────────
 *
 * Counters reset when the process does: every deploy, and whenever Render moves
 * the instance. That is a real weakening and worth naming precisely — it grants
 * an attacker a fresh budget at moments they cannot choose or predict, which is
 * not a bypass. Brute force is defeated by the limit holding over the hours an
 * attack takes, not by it surviving a deploy.
 *
 * Persisting the counters in Postgres would fix that and cost far more than it
 * is worth: every limited request would wake Neon, and §3.2's compute budget is
 * the tightest constraint in the project.
 */
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly windows = new Map<string, Window>();
  private readonly sweeper: NodeJS.Timeout;

  constructor() {
    this.sweeper = setInterval(() => {
      this.sweep();
    }, SWEEP_INTERVAL_MS);
    // Must not hold the event loop open, or SIGTERM on a Render deploy would
    // wait out the interval before the process exits.
    this.sweeper.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweeper);
  }

  /** Identifiers currently tracked — the number `MAX_TRACKED_KEYS` bounds. */
  get size(): number {
    return this.windows.size;
  }

  /**
   * Synchronous on purpose: the signature is the proof that rate limiting no
   * longer performs I/O, and nothing on the request path can now be delayed by
   * a rate-limit store being slow or unreachable.
   */
  limit(identifier: string, limit: number, windowSec: number): RateLimitResult {
    const now = Date.now();
    const windowMs = windowSec * 1000;
    const previous = this.windows.get(identifier);
    const hits = previous ? previous.hits.filter((at) => at > now - windowMs) : [];

    /**
     * A rejected request is not recorded.
     *
     * Counting it would push the newest hit forward on every retry, so a client
     * hammering a spent budget would extend its own lockout indefinitely and
     * never be let back in — a self-inflicted denial of service on a caller
     * whose only crime is an aggressive retry loop.
     */
    if (hits.length >= limit) {
      this.store(identifier, hits, windowMs);
      return { success: false, limit, remaining: 0, reset: hits[0] + windowMs };
    }

    hits.push(now);
    this.store(identifier, hits, windowMs);
    return {
      success: true,
      limit,
      remaining: limit - hits.length,
      reset: hits[0] + windowMs,
    };
  }

  private store(key: string, hits: number[], windowMs: number): void {
    if (this.windows.size >= MAX_TRACKED_KEYS && !this.windows.has(key)) {
      this.sweep();
      if (this.windows.size >= MAX_TRACKED_KEYS) {
        // Still full of live windows. Drop the oldest — `Map` iterates in
        // insertion order, so the first key is the longest-tracked one.
        for (const oldest of this.windows.keys()) {
          this.windows.delete(oldest);
          break;
        }
      }
    }

    this.windows.set(key, { hits, expiresAt: hits[hits.length - 1] + windowMs });
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, window] of this.windows) {
      if (window.expiresAt <= now) this.windows.delete(key);
    }
  }
}
