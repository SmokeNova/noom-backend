import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { AuthEmailSender, type AuthEmailEnv, publicAuthUrl } from './auth-email';

const env: AuthEmailEnv = {
  NODE_ENV: 'test',
  PUBLIC_ORIGIN: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  AUTH_EMAIL_MODE: 'resend',
  RESEND_API_KEY: 're_test',
  AUTH_EMAIL_FROM: 'no-reply@noom.maazimran.dev',
};

afterEach(() => vi.restoreAllMocks());

describe('publicAuthUrl', () => {
  it('routes Better Auth links through the browser-facing API proxy', () => {
    expect(
      publicAuthUrl(
        'http://localhost:3000/auth/verify-email?token=secret&callbackURL=%2Femail-verified',
        env.PUBLIC_ORIGIN,
      ),
    ).toBe(
      'http://localhost:3000/api/auth/verify-email?token=secret&callbackURL=%2Femail-verified',
    );
  });

  it('rejects another origin or a non-auth path', () => {
    expect(() =>
      publicAuthUrl('https://evil.example/auth/verify-email', env.PUBLIC_ORIGIN),
    ).toThrow();
    expect(() => publicAuthUrl('http://localhost:3000/other', env.PUBLIC_ORIGIN)).toThrow();
  });
});

describe('AuthEmailSender', () => {
  it('sends a verification email with the public link and configured sender', async () => {
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter);

    await sender.send(
      'verification',
      'maya@example.com',
      'http://localhost:3000/auth/verify-email?token=x',
    );

    expect(request).toHaveBeenCalledOnce();
    const [endpoint, options] = request.mock.calls[0];
    expect(endpoint).toBe('https://api.resend.com/emails');
    if (typeof options?.body !== 'string') throw new Error('Missing email request body');
    const body = JSON.parse(options.body) as Record<string, unknown>;
    expect(body.from).toBe('Noom <no-reply@noom.maazimran.dev>');
    expect(body.to).toEqual(['maya@example.com']);
    expect(body.text).toContain('http://localhost:3000/api/auth/verify-email?token=x');
    limiter.onModuleDestroy();
  });

  it('limits repeated sends to one recipient and hides provider response details', async () => {
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter);
    const url = 'http://localhost:3000/auth/reset-password/token?callbackURL=%2Freset-password';
    for (let i = 0; i < 4; i += 1) await sender.send('password_reset', 'maya@example.com', url);
    expect(request).toHaveBeenCalledTimes(3);

    request.mockResolvedValue(new Response('recipient and secret token', { status: 429 }));
    await expect(sender.send('password_reset', 'other@example.com', url)).rejects.toThrow(
      'Resend rejected an authentication email (429)',
    );
    limiter.onModuleDestroy();
  });
});
