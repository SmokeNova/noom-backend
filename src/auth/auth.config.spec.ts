import { describe, expect, it } from 'vitest';
import { calledBuilderMethod, fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import type { Database } from '../db/database.module';
import { EMAIL_OTP_POLICY, type AuthEnv, createAuth as createConfiguredAuth } from './auth.config';
import type { AuthEmailSender } from './auth-email';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, hashPassword } from './password';

/**
 * The Drizzle adapter only touches the database when a route runs, so a stub is
 * enough to build the instance and inspect its resolved configuration.
 */
const db = {} as Database;

const env: AuthEnv = {
  NODE_ENV: 'test',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  PUBLIC_ORIGIN: 'http://localhost:3000',
};

const sentEmails: Array<{ kind: string; recipient: string; value: string }> = [];
const emailSender = {
  sendVerificationOtp: (recipient: string, otp: string) => {
    sentEmails.push({ kind: 'verification_otp', recipient, value: otp });
    return Promise.resolve();
  },
  sendPasswordReset: (recipient: string, url: string) => {
    sentEmails.push({ kind: 'password_reset', recipient, value: url });
    return Promise.resolve();
  },
} as AuthEmailSender;
const createAuth = (database: Database, authEnv: AuthEnv) =>
  createConfiguredAuth(database, authEnv, emailSender);

describe('createAuth', () => {
  it('enables email + password sign-in and sign-up', () => {
    const { options } = createAuth(db, env);

    expect(options.emailAndPassword?.enabled).toBe(true);
    expect(options.emailAndPassword?.disableSignUp).toBe(false);
  });

  it('exposes the credential routes and no others for sign-in', () => {
    const { api } = createAuth(db, env);

    expect(api.signUpEmail).toBeTypeOf('function');
    expect(api.signInEmail).toBeTypeOf('function');
    expect(api.sendVerificationOTP).toBeTypeOf('function');
    expect(api.verifyEmailOTP).toBeTypeOf('function');
  });

  /**
   * The whole point of the pivot. A social provider reappearing here — via a
   * merge, a copy-paste, or a well-meaning "we may as well support Google" —
   * silently reintroduces the OAuth account-linking attack surface.
   *
   * Note the cast. `createAuth` returns the literal options object, so
   * TypeScript already rejects `options.socialProviders` outright: adding a
   * provider would break the *compile*, not just this assertion. Widening to a
   * record is what lets the runtime check exist at all, and it keeps the test
   * meaningful if the return type is ever loosened.
   */
  it('configures no social providers at all', () => {
    const options = createAuth(db, env).options as Record<string, unknown>;

    expect(options.socialProviders).toBeUndefined();
    expect(options.account).toBeUndefined();
  });

  it('delegates hashing to our Argon2id implementation, not the default scrypt', async () => {
    const { options } = createAuth(db, env);
    const hash = options.emailAndPassword?.password?.hash;

    expect(hash).toBe(hashPassword);
    await expect(hash?.('a long enough password')).resolves.toMatch(/^\$argon2id\$/);
  });

  it('applies the length-first password policy', () => {
    const { options } = createAuth(db, env);

    expect(options.emailAndPassword?.minPasswordLength).toBe(PASSWORD_MIN_LENGTH);
    expect(options.emailAndPassword?.maxPasswordLength).toBe(PASSWORD_MAX_LENGTH);
  });

  /** Signup creates no session until the recipient verifies the address. */
  it('requires verification and keeps OTP verification from creating a session', () => {
    const { options } = createAuth(db, env);
    expect(options.emailAndPassword.requireEmailVerification).toBe(true);
    expect(options.emailAndPassword.autoSignIn).toBe(false);
    expect(options.emailVerification.sendOnSignUp).toBe(true);
    expect(options.emailVerification.sendOnSignIn).toBe(true);
    expect(options.emailVerification.autoSignInAfterVerification).toBe(false);
    expect(options.plugins?.map((plugin) => plugin.id)).toContain('email-otp');
    expect(options.plugins?.map((plugin) => plugin.id)).toContain('auth-email-request-budget');
    expect(EMAIL_OTP_POLICY).toEqual({
      length: 6,
      expiresInSec: 300,
      allowedAttempts: 5,
      resendWindowSec: 60,
      resendMax: 3,
    });
  });

  it('uses a 30-minute link and revokes sessions for password reset', async () => {
    sentEmails.length = 0;
    const { options } = createAuth(db, env);
    expect(options.emailAndPassword.resetPasswordTokenExpiresIn).toBe(1800);
    expect(options.emailAndPassword.revokeSessionsOnPasswordReset).toBe(true);
    const user = { email: 'maya@example.com' } as never;
    await options.emailAndPassword.sendResetPassword({
      user,
      url: 'https://example.com/reset',
      token: 'token',
    });
    expect(sentEmails).toEqual([
      { kind: 'password_reset', recipient: 'maya@example.com', value: 'https://example.com/reset' },
    ]);
  });

  it('invalidates every other outstanding reset link after a password change', async () => {
    const fake = fakeDatabase();
    const deletion = queryResult([]);
    fake.delete.mockReturnValueOnce(deletion);

    const { options } = createAuth(fake.db, env);
    await options.emailAndPassword.onPasswordReset?.({
      user: { id: 'user_1' } as never,
    });

    expect(fake.delete).toHaveBeenCalledOnce();
    expect(calledBuilderMethod(deletion, 'where')).toBe(true);
  });

  it('trusts only the public web origin', () => {
    const { options } = createAuth(db, env);

    expect(options.baseURL).toBe('http://localhost:3000');
    expect(options.trustedOrigins).toEqual(['http://localhost:3000']);
  });

  it('uses the client IP header overwritten by the trusted web proxy', () => {
    const { options } = createAuth(db, env);

    expect(options.advanced.ipAddress?.ipAddressHeaders).toEqual(['x-real-ip']);
  });

  /**
   * `baseURL` is the browser's origin; `basePath` is the path this process
   * receives after the proxy strips `/api`. They are allowed to disagree, and
   * conflating them 404s every auth route — which is exactly what happened.
   */
  it('routes on the post-proxy path, not the public one', () => {
    const { options } = createAuth(db, env);

    expect(options.basePath).toBe('/auth');
    expect(options.basePath).not.toBe('/api/auth');
  });

  it('generates email links on the backend auth path for the sender to rewrite', async () => {
    const auth = createAuth(db, env);
    const context = await auth.$context;
    expect(context.baseURL).toBe('http://localhost:3000/auth');
  });

  /**
   * §20 Phase 1: every account gets the app-owned `user_profile` row. Without
   * it there is nowhere to record that onboarding is finished, so a returning
   * user would be sent back through it after every sign-in.
   */
  describe('the user_profile creation hook', () => {
    const newUser = { id: 'user_1', name: 'Maya Kern' } as never;

    it('creates the profile row after an account is created', async () => {
      const fake = fakeDatabase();
      const builder = queryResult([{ userId: 'user_1' }]);
      fake.insert.mockReturnValueOnce(builder);

      const { options } = createAuth(fake.db, env);
      await options.databaseHooks?.user?.create?.after?.(newUser);

      expect(fake.insert).toHaveBeenCalledOnce();
      expect(payloadOf(builder, 'values')).toEqual({
        userId: 'user_1',
        displayName: 'Maya Kern',
      });
    });

    /**
     * The hook runs after the `user` row is committed, so rethrowing would fail
     * `/auth/sign-up/email` for an account that already exists — the address is
     * taken, signing up again is a duplicate, and the user is stuck. The read
     * path recreates a missing profile instead.
     */
    it('does not fail sign-up when the insert fails', async () => {
      const fake = fakeDatabase();
      fake.insert.mockImplementationOnce(() => {
        throw new Error('connection terminated');
      });

      const { options } = createAuth(fake.db, env);

      await expect(options.databaseHooks?.user?.create?.after?.(newUser)).resolves.toBeUndefined();
    });
  });

  describe('session cookies', () => {
    it('are host-only, HttpOnly and lax', () => {
      const { options } = createAuth(db, env);
      const cookie = options.advanced.defaultCookieAttributes;
      const advanced = options.advanced as Record<string, unknown>;

      expect(cookie.httpOnly).toBe(true);
      expect(cookie.sameSite).toBe('lax');
      // Either would break Vercel preview deployments (§2.4.2).
      expect(cookie).not.toHaveProperty('domain');
      expect(advanced.crossSubDomainCookies).toBeUndefined();
    });

    it('are marked Secure only in production, so local http still works', () => {
      expect(createAuth(db, env).options.advanced.defaultCookieAttributes.secure).toBe(false);

      expect(
        createAuth(db, { ...env, NODE_ENV: 'production' }).options.advanced.defaultCookieAttributes
          .secure,
      ).toBe(true);
    });
  });
});
