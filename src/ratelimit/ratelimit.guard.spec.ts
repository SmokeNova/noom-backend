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

  const limit = vi.fn().mockResolvedValue({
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

  it('passes straight through when the route declares no limit', async () => {
    const { guard, limit } = guardWith(undefined);
    const { context } = buildContext({});

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(limit).not.toHaveBeenCalled();
  });

  it('allows a request inside the budget and publishes the headers', async () => {
    const { guard } = guardWith({ limit: 5, windowSec: 60 });
    const { context, res } = buildContext({ userId: 'user_1' });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 5);
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 4);
  });

  it('throws 429 with a Retry-After once the budget is spent', async () => {
    const { guard } = guardWith({ limit: 5, windowSec: 60 }, false);
    const { context, res } = buildContext({ userId: 'user_1' });

    await expect(guard.canActivate(context)).rejects.toThrow(HttpException);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(Number));
  });

  it('reports rate_limited as the machine-readable error code', async () => {
    const { guard } = guardWith({ limit: 1, windowSec: 60 }, false);
    const { context } = buildContext({});

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: { statusCode: 429, error: 'rate_limited' },
    });
  });

  describe('key scoping', () => {
    it('keys on the user when one is signed in', async () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'user' });
      const { context } = buildContext({ userId: 'user_42' });

      await guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(expect.stringContaining('user:user_42'), 5, 60);
    });

    it('falls back to the IP for an anonymous caller rather than one shared bucket', async () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'user' });
      const { context } = buildContext({ headers: { 'x-real-ip': '203.0.113.5' } });

      await guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(expect.stringContaining('ip:203.0.113.5'), 5, 60);
    });

    it('ignores the session entirely when the scope is ip', async () => {
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60, scope: 'ip' });
      const { context } = buildContext({
        userId: 'user_42',
        headers: { 'x-real-ip': '203.0.113.5' },
      });

      await guard.canActivate(context);
      const key = limit.mock.calls[0][0] as string;
      expect(key).toContain('ip:203.0.113.5');
      expect(key).not.toContain('user_42');
    });

    it('folds the route param into an ip+resource key', async () => {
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

      await guard.canActivate(context);
      expect(limit).toHaveBeenCalledWith(
        expect.stringContaining('ip:203.0.113.5:res:video_9'),
        5,
        900,
      );
    });

    it('separates two routes that share a limit and a caller', async () => {
      // The key includes Controller.handler, so `POST /comments` and
      // `POST /videos` cannot drain each other's budget.
      const { guard, limit } = guardWith({ limit: 5, windowSec: 60 });
      const { context } = buildContext({ userId: 'user_1' });

      await guard.canActivate(context);
      expect(limit.mock.calls[0][0]).toContain('VideosController.create');
    });
  });
});
