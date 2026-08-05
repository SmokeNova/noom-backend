import { HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { RateLimitOptions } from './ratelimit.decorator';
import { RateLimitGuard } from './ratelimit.guard';
import type { RateLimitService } from './ratelimit.service';

interface ContextInput {
  options?: RateLimitOptions;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  userId?: string;
}

function buildContext({ headers = {}, params = {}, userId }: ContextInput) {
  const req: Record<string, unknown> = { headers, params, ip: '192.0.2.1' };
  if (userId) req[REQUEST_USER_KEY] = { id: userId };

  const res = { setHeader: vi.fn() };

  const context = {
    getHandler: () => function create() {},
    getClass: () => class VideosController {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;

  return { context, res };
}

function guardWith(options: RateLimitOptions | undefined, allow = true) {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(options),
  } as unknown as Reflector;

  const limit = vi.fn().mockReturnValue({
    success: allow,
    limit: options?.limit ?? 0,
    remaining: allow ? 4 : 0,
    reset: Date.now() + 60_000,
  });

  const service = { limit } as unknown as RateLimitService;
  return { guard: new RateLimitGuard(reflector, service), limit };
}

describe('RateLimitGuard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('passes straight through when the route declares no limit', () => {
    const { guard, limit } = guardWith(undefined);
    const { context } = buildContext({});

    expect(guard.canActivate(context)).toBe(true);
    expect(limit).not.toHaveBeenCalled();
  });

  it('allows a request inside the budget and publishes the headers', () => {
    const { guard } = guardWith({ limit: 5, windowSec: 60 });
    const { context, res } = buildContext({ userId: 'user_1' });

    expect(guard.canActivate(context)).toBe(true);
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 5);
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 4);
  });

  it('throws 429 with a Retry-After once the budget is spent', () => {
    const { guard } = guardWith({ limit: 5, windowSec: 60 }, false);
    const { context, res } = buildContext({ userId: 'user_1' });

    expect(() => guard.canActivate(context)).toThrow(HttpException);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(Number));
  });

  it('reports rate_limited as the machine-readable error code', () => {
    const { guard } = guardWith({ limit: 1, windowSec: 60 }, false);
    const { context } = buildContext({});

    expect(() => guard.canActivate(context)).toThrow(
      expect.objectContaining({
        response: { statusCode: 429, error: 'rate_limited', retryAfter: expect.any(Number) },
      }),
    );
  });

  describe('key scoping', () => {
    it('keys on the user when one is signed in', () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'user' });
      const { context } = buildContext({ userId: 'user_42' });

      guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(expect.stringContaining('user:user_42'), 5, 60);
    });

    it('falls back to the IP for an anonymous caller rather than one shared bucket', () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'user' });
      const { context } = buildContext({ headers: { 'x-real-ip': '203.0.113.5' } });

      guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(expect.stringContaining('ip:203.0.113.5'), 5, 60);
    });

    it('ignores the session entirely when the scope is ip', () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'ip' });
      const { context } = buildContext({
        userId: 'user_42',
        headers: { 'x-real-ip': '203.0.113.5' },
      });

      guard.canActivate(context);
      const key = limit.mock.calls[0][0] as string;
      expect(key).toContain('ip:203.0.113.5');
      expect(key).not.toContain('user_42');
    });

    it('folds the route param into an ip+resource key', () => {
      const { guard, limit } = guardWith({
        limit: 5,
        windowSec: 900,
        scope: 'ip+resource',
        resourceParam: 'id',
      });
      const { context } = buildContext({
        params: { id: 'video_9' },
        headers: { 'x-real-ip': '203.0.113.5' },
      });

      guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(
        expect.stringContaining('ip:203.0.113.5:res:video_9'),
        5,
        900,
      );
    });

    /**
     * §13.4's "5 transcript generations per video per hour". Keyed on the
     * account rather than the address because the budget being spent is the
     * project's AI quota, not the caller's: an IP key would let one user with a
     * hotspot spend it repeatedly, and would make two colleagues behind one
     * office NAT share a limit meant for one person.
     */
    it('folds the route param into a user+resource key', () => {
      const { guard, limit } = guardWith({
        limit: 5,
        windowSec: 3600,
        scope: 'user+resource',
        resourceParam: 'id',
      });
      const { context } = buildContext({
        userId: 'user_42',
        params: { id: 'video_9' },
        headers: { 'x-real-ip': '203.0.113.5' },
      });

      guard.canActivate(context);
      const key = limit.mock.calls[0][0] as string;
      expect(key).toContain('user:user_42:res:video_9');
      expect(key).not.toContain('203.0.113.5');
    });

    it('falls back to the IP for an anonymous user+resource caller', () => {
      const { guard, limit } = guardWith({
        limit: 5,
        windowSec: 3600,
        scope: 'user+resource',
        resourceParam: 'id',
      });
      const { context } = buildContext({
        params: { id: 'video_9' },
        headers: { 'x-real-ip': '203.0.113.5' },
      });

      guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(
        expect.stringContaining('ip:203.0.113.5:res:video_9'),
        5,
        3600,
      );
    });

    it('separates two routes that share a limit and a caller', () => {
      // The key includes Controller.handler, so `POST /comments` and
      // `POST /videos` cannot drain each other's budget.
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60 });
      const { context } = buildContext({ userId: 'user_1' });

      guard.canActivate(context);
      expect(limit.mock.calls[0][0]).toContain('VideosController.create');
    });
  });
});
