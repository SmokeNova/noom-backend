import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.schema';
import { ProxyGuard } from './proxy.guard';

const SECRET = 'p'.repeat(24);

function configWith(secret: string | undefined): ConfigService<Env, true> {
  return { get: vi.fn().mockReturnValue(secret) } as unknown as ConfigService<Env, true>;
}

function contextFor(
  headers: Record<string, string | string[]>,
  path = '/videos',
): ExecutionContext {
  const req = { headers, path, url: path, method: 'GET' };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('ProxyGuard', () => {
  let guard: ProxyGuard;

  beforeEach(() => {
    guard = new ProxyGuard(configWith(SECRET));
  });

  it('allows a request carrying the shared secret', () => {
    expect(guard.canActivate(contextFor({ 'x-proxy-secret': SECRET }))).toBe(true);
  });

  it('rejects a request with no secret at all', () => {
    expect(() => guard.canActivate(contextFor({}))).toThrow(ForbiddenException);
  });

  it('rejects a wrong secret of the same length', () => {
    expect(() => guard.canActivate(contextFor({ 'x-proxy-secret': 'q'.repeat(24) }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a correct prefix of the wrong length', () => {
    // `timingSafeEqual` throws on a length mismatch, so the length check has to
    // come first — this is the test that catches removing it.
    expect(() => guard.canActivate(contextFor({ 'x-proxy-secret': SECRET.slice(0, 10) }))).toThrow(
      ForbiddenException,
    );
  });

  it('reads the first value when the header arrives repeated', () => {
    expect(guard.canActivate(contextFor({ 'x-proxy-secret': [SECRET, 'other'] }))).toBe(true);
  });

  it('exempts /health so uptime checks work without the secret', () => {
    expect(guard.canActivate(contextFor({}, '/health'))).toBe(true);
  });

  it('does not exempt a path that merely starts similarly', () => {
    expect(() => guard.canActivate(contextFor({}, '/videos/health'))).toThrow(ForbiddenException);
  });

  it('is a no-op when no secret is configured, i.e. locally', () => {
    const local = new ProxyGuard(configWith(undefined));
    expect(local.canActivate(contextFor({}))).toBe(true);
  });
});
