import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import type { Env } from '../config/env.schema';

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix ms at which the window resets. */
  reset: number;
}

/**
 * Sliding-window limiting backed by Upstash Redis.
 *
 * Redis rather than `@nestjs/throttler` because serverless invocations share no
 * memory — an in-process counter resets on every cold start, which makes it a
 * backstop at best (§14.2).
 *
 * When Upstash is not configured the service **allows everything** and says so
 * once at boot. That is deliberate: locally you want the API to work without a
 * Redis account, and `validateEnv` already makes the credentials mandatory in
 * production, so this can never silently fail open where it matters.
 */
@Injectable()
export class RateLimitService implements OnModuleInit {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly redis: Redis | null;
  private readonly limiters = new Map<string, Ratelimit>();

  constructor(private readonly config: ConfigService<Env, true>) {
    const url = config.get('UPSTASH_REDIS_REST_URL', { infer: true });
    const token = config.get('UPSTASH_REDIS_REST_TOKEN', { infer: true });
    this.redis = url && token ? new Redis({ url, token }) : null;
  }

  onModuleInit(): void {
    if (!this.redis) {
      this.logger.warn(
        'UPSTASH_REDIS_REST_URL is unset — rate limiting is disabled for this process',
      );
    }
  }

  get enabled(): boolean {
    return this.redis !== null;
  }

  async limit(identifier: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    if (!this.redis) {
      return { success: true, limit, remaining: limit, reset: Date.now() + windowSec * 1000 };
    }

    const result = await this.limiterFor(limit, windowSec).limit(identifier);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  }

  /**
   * One `Ratelimit` per (limit, window) pair, cached for the lifetime of the
   * process. Constructing them per request would be wasteful, and the prefix
   * has to encode the window or two routes with different budgets would share
   * a counter.
   */
  private limiterFor(limit: number, windowSec: number): Ratelimit {
    const key = `${limit}:${windowSec}`;
    let limiter = this.limiters.get(key);

    if (!limiter) {
      limiter = new Ratelimit({
        redis: this.redis!,
        limiter: Ratelimit.slidingWindow(limit, `${windowSec} s`),
        prefix: `noom:rl:${key}`,
        analytics: false,
      });
      this.limiters.set(key, limiter);
    }
    return limiter;
  }
}
