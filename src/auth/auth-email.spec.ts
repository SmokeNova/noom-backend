import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { AuthEmailSender, type AuthEmailEnv, publicAuthUrl } from './auth-email';

const env: AuthEmailEnv = {
  PUBLIC_ORIGIN: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  RESEND_API_KEY: 're_test',
  AUTH_EMAIL_FROM: 'no-reply@noom.maazimran.dev',
};

function emailClient() {
  return {
    send: vi.fn().mockResolvedValue({
      data: { id: 'email_1' },
      error: null,
      headers: null,
    }),
  };
}

afterEach(() => vi.restoreAllMocks());

describe('publicAuthUrl', () => {
  it('routes Better Auth links through the browser-facing API proxy', () => {
    expect(
      publicAuthUrl(
        'http://localhost:3000/auth/reset-password/secret?callbackURL=%2Freset-password',
        env.PUBLIC_ORIGIN,
      ),
    ).toBe('http://localhost:3000/api/auth/reset-password/secret?callbackURL=%2Freset-password');
  });

  it('rejects another origin or a non-auth path', () => {
    expect(() =>
      publicAuthUrl('https://evil.example/auth/reset-password/token', env.PUBLIC_ORIGIN),
    ).toThrow();
    expect(() => publicAuthUrl('http://localhost:3000/other', env.PUBLIC_ORIGIN)).toThrow();
  });
});

describe('AuthEmailSender', () => {
  it('sends a branded OTP email through the configured domain', async () => {
    const client = emailClient();
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter, client);

    await sender.sendVerificationOtp(' Maya@Example.com ', '123456');

    expect(client.send).toHaveBeenCalledOnce();
    const [body, options] = client.send.mock.calls[0];
    expect(body).toMatchObject({
      from: 'Noom <no-reply@noom.maazimran.dev>',
      to: ['maya@example.com'],
      subject: '123456 is your Noom verification code',
      tags: [{ name: 'auth_type', value: 'verification_otp' }],
    });
    expect(body.html).toContain('Verify your email');
    expect(body.html).toContain('123456');
    expect(body.html).toContain('#5b4bff');
    expect(body.text).toContain('expires in 5 minutes');
    expect(options.idempotencyKey).toMatch(/^noom-auth-[a-f0-9]{64}$/);
    expect(options.idempotencyKey).not.toContain('123456');
    expect(options.idempotencyKey).not.toContain('maya@example.com');
    limiter.onModuleDestroy();
  });

  it('rewrites and sends a single-use password-reset link', async () => {
    const client = emailClient();
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter, client);

    await sender.sendPasswordReset(
      'maya@example.com',
      'http://localhost:3000/auth/reset-password/token?callbackURL=%2Freset-password',
    );

    const [body] = client.send.mock.calls[0];
    expect(body.subject).toBe('Reset your Noom password');
    expect(body.html).toContain(
      'http://localhost:3000/api/auth/reset-password/token?callbackURL=%2Freset-password',
    );
    expect(body.text).toContain('expires in 30 minutes');
    limiter.onModuleDestroy();
  });

  it('keeps independent recipient budgets for verification and recovery', async () => {
    const client = emailClient();
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter, client);
    const url = 'http://localhost:3000/auth/reset-password/token?callbackURL=%2Freset-password';

    for (let i = 0; i < 4; i += 1)
      await sender.sendVerificationOtp('maya@example.com', `12345${i}`);
    for (let i = 0; i < 4; i += 1) await sender.sendPasswordReset('maya@example.com', url);

    expect(client.send).toHaveBeenCalledTimes(6);
    limiter.onModuleDestroy();
  });

  it('hides provider response details from thrown errors', async () => {
    const client = emailClient();
    client.send.mockResolvedValueOnce({
      data: null,
      error: {
        name: 'rate_limit_exceeded',
        message: 'recipient and secret token',
        statusCode: 429,
      },
      headers: null,
    });
    const limiter = new RateLimitService();
    const sender = new AuthEmailSender(env, limiter, client);

    await expect(sender.sendVerificationOtp('maya@example.com', '123456')).rejects.toThrow(
      'Resend rejected an authentication email (429)',
    );
    limiter.onModuleDestroy();
  });
});
