import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { REQUEST_USER_KEY } from '../auth.constants';
import type { AuthService, SessionUser } from '../auth.service';
import { AuthGuard } from './auth.guard';
import { OptionalAuthGuard } from './optional-auth.guard';

const USER: SessionUser = {
  id: 'user_1',
  email: 'maya@example.com',
  name: 'Maya Kern',
  image: null,
  emailVerified: true,
};

function contextFor(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function serviceReturning(user: SessionUser | null): AuthService {
  return { getSessionUser: vi.fn().mockResolvedValue(user) } as unknown as AuthService;
}

describe('AuthGuard', () => {
  it('attaches the resolved user to the request', async () => {
    const req = { headers: { cookie: 'noom.session_token=abc' } };
    const guard = new AuthGuard(serviceReturning(USER));

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(Reflect.get(req, REQUEST_USER_KEY)).toEqual(USER);
  });

  it('401s when there is no session', async () => {
    const guard = new AuthGuard(serviceReturning(null));
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('does not leave a partial user on the request when it rejects', async () => {
    const req = { headers: {} };
    const guard = new AuthGuard(serviceReturning(null));

    await expect(guard.canActivate(contextFor(req))).rejects.toThrow();
    expect(Reflect.get(req, REQUEST_USER_KEY)).toBeUndefined();
  });

  it('passes the request headers through to session resolution', async () => {
    const service = serviceReturning(USER);
    const headers = { cookie: 'noom.session_token=abc' };

    await new AuthGuard(service).canActivate(contextFor({ headers }));
    expect(service.getSessionUser).toHaveBeenCalledWith(headers);
  });
});

describe('OptionalAuthGuard', () => {
  it('attaches the user when a session exists', async () => {
    const req = { headers: {} };
    const guard = new OptionalAuthGuard(serviceReturning(USER));

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(Reflect.get(req, REQUEST_USER_KEY)).toEqual(USER);
  });

  it('lets an anonymous viewer through with no user attached', async () => {
    const req = { headers: {} };
    const guard = new OptionalAuthGuard(serviceReturning(null));

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(Reflect.get(req, REQUEST_USER_KEY)).toBeUndefined();
  });
});
