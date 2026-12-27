import { APIError, betterAuth, type BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { and, eq, like } from 'drizzle-orm';
import type { Env } from '../config/env.schema';
import { reportError } from '../common/observability/error-reporter';
import type { Database } from '../db/database.module';
import * as schema from '../db/schema';
import { ensureUserProfile } from '../users/user-profile.repository';
import { AUTH_BASE_PATH } from './auth.constants';
import { AuthEmailSender } from './auth-email';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, hashPassword, verifyPassword } from './password';
import { supportAuthPlugin } from './support/support-auth.plugin';
import type { SupportSignInService } from './support/support-sign-in.service';

export type Auth = ReturnType<typeof createAuth>;

export const EMAIL_OTP_POLICY = {
  length: 6,
  expiresInSec: 5 * 60,
  allowedAttempts: 5,
  resendWindowSec: 60,
  resendMax: 3,
} as const;

/** Exactly the env this factory reads — nothing wider, so callers can't guess. */
export type AuthEnv = Pick<Env, 'NODE_ENV' | 'BETTER_AUTH_SECRET' | 'PUBLIC_ORIGIN'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reject user-triggered email requests before Better Auth rotates an OTP or
 * creates a reset token. The email address is always charged, even when no
 * account exists, so the response remains safe against account enumeration.
 */
function authEmailRequestBudget(emailSender: AuthEmailSender): BetterAuthPlugin {
  return {
    id: 'auth-email-request-budget',
    hooks: {
      before: [
        {
          matcher: ({ path }) =>
            path === '/email-otp/send-verification-otp' || path === '/request-password-reset',
          handler: createAuthMiddleware((ctx) => {
            const body: unknown = ctx.body;
            if (!isRecord(body)) return Promise.resolve();

            const email = typeof body.email === 'string' ? body.email : undefined;
            const kind =
              ctx.path === '/request-password-reset'
                ? 'password_reset'
                : body.type === 'email-verification'
                  ? 'verification_otp'
                  : undefined;

            if (!email || !kind || emailSender.reserveRequest(kind, email)) {
              return Promise.resolve();
            }

            throw APIError.from('TOO_MANY_REQUESTS', {
              code: 'AUTH_EMAIL_RATE_LIMITED',
              message: 'Too many email requests. Wait before trying again.',
            });
          }),
        },
      ],
    },
  };
}

/**
 * Better Auth lives inside NestJS because NestJS owns the database — that is
 * what makes `videos.owner_id → user.id` a real foreign key instead of a
 * cross-service join (§7.1).
 *
 * ── Why Better Auth is still here after dropping OAuth ──────────────────────
 *
 * Removing social sign-in removes the OAuth dance, not the hard part. What
 * remains is session management, and hand-rolling it means reimplementing:
 * session token generation and rotation, `HttpOnly`/`SameSite`/`Secure` cookie
 * handling, sliding expiry, signed cookie integrity, CSRF origin checks,
 * password-reset tokens, and the DB adapter. Every one of those is a place to
 * introduce a vulnerability that no test we would think to write catches.
 *
 * Email + password is a first-class Better Auth feature rather than a bolt-on,
 * the `account.password` column it needs is already in our migrations, and
 * `emailAndPassword.password` lets us supply our own Argon2id hasher — so we
 * keep the parts that are easy to get wrong and control the part we care about.
 * The web app also gets `better-auth/react` for free.
 */
export function createAuth(
  db: Database,
  env: AuthEnv,
  emailSender: AuthEmailSender,
  support?: SupportSignInService,
) {
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),

    secret: env.BETTER_AUTH_SECRET,

    /**
     * `baseURL` is the origin the BROWSER uses, not this deployment's hostname —
     * the web app proxies to us, so that is what appears in `Origin` headers and
     * what the CSRF check compares against (§2.4.2).
     *
     * `basePath`, by contrast, is a *server-side routing* concern: Better Auth
     * matches it against the incoming request path. Those two disagree here, and
     * deliberately so. The browser calls `/api/auth/sign-in/email` on :3000; the
     * proxy strips `/api` and this process sees `/auth/sign-in/email`. Set
     * `basePath` to the public `/api/auth` and every auth route 404s, because no
     * request ever arrives under that prefix. `AuthController` and the
     * body-parser skip read the same constant, so they cannot drift apart.
     */
    baseURL: env.PUBLIC_ORIGIN,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: [env.PUBLIC_ORIGIN],

    emailAndPassword: {
      enabled: true,
      disableSignUp: false,
      requireEmailVerification: true,

      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,

      /**
       * Argon2id instead of Better Auth's default scrypt. Both are OWASP-
       * approved; Argon2id is the cheat sheet's first choice, and the native
       * binding is an order of magnitude faster than a JS scrypt at equivalent
       * cost — which means we can afford stronger parameters, not that logins
       * get cheaper to attack. See `password.ts`.
       */
      password: { hash: hashPassword, verify: verifyPassword },

      autoSignIn: false,
      sendResetPassword: ({ user, url }) => {
        void emailSender.sendPasswordReset(user.email, url).catch((error: unknown) => {
          reportError(error, { feature: 'auth', operation: 'send_password_reset' });
        });
        return Promise.resolve();
      },
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 30 * 60,
      onPasswordReset: async ({ user }) => {
        try {
          // Better Auth consumes the link that was used, but leaves any other
          // reset links for this account alive. Once the password changes,
          // every older recovery link must stop working as well.
          await db
            .delete(schema.verification)
            .where(
              and(
                eq(schema.verification.value, user.id),
                like(schema.verification.identifier, 'reset-password:%'),
              ),
            );
        } catch (error) {
          // Do not interrupt Better Auth before it reaches its built-in session
          // revocation. The failure is operationally visible and the remaining
          // links still expire at the hard 30-minute ceiling.
          reportError(error, {
            feature: 'auth',
            operation: 'revoke_password_reset_tokens',
            userId: user.id,
          });
        }
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: false,
    },

    plugins: [
      supportAuthPlugin(new URL(env.PUBLIC_ORIGIN).origin, support),
      authEmailRequestBudget(emailSender),
      emailOTP({
        overrideDefaultEmailVerification: true,
        disableSignUp: true,
        otpLength: EMAIL_OTP_POLICY.length,
        expiresIn: EMAIL_OTP_POLICY.expiresInSec,
        allowedAttempts: EMAIL_OTP_POLICY.allowedAttempts,
        storeOTP: 'hashed',
        resendStrategy: 'rotate',
        rateLimit: {
          window: EMAIL_OTP_POLICY.resendWindowSec,
          max: EMAIL_OTP_POLICY.resendMax,
        },
        sendVerificationOTP: ({ email, otp, type }) => {
          // The plugin also exposes optional passwordless sign-in/reset routes.
          // Noom deliberately supports neither: password reset remains a
          // database-backed one-time link, and sessions require a password.
          if (type !== 'email-verification') return Promise.resolve();
          void emailSender.sendVerificationOtp(email, otp).catch((error: unknown) => {
            reportError(error, { feature: 'auth', operation: 'send_verification_otp' });
          });
          return Promise.resolve();
        },
      }),
    ],

    /**
     * No `socialProviders` and no `account.accountLinking`. Credentials are the
     * only sign-in path, so there is nothing to link — and account linking is
     * precisely where the OAuth takeover advisories live (GHSA-g38m-r43w-p2q7).
     * Not configuring it is the strongest form of not being exposed to it.
     */

    advanced: {
      /**
       * The web proxy overwrites `x-real-ip` from Vercel's trusted client-IP
       * header before adding the shared proxy secret. Tell Better Auth to use
       * that single-value header too; its default rejects forwarded chains and
       * otherwise collapses every caller into one fallback rate-limit bucket.
       */
      ipAddress: { ipAddressHeaders: ['x-real-ip'] },
      /**
       * No `crossSubDomainCookies` and no `domain`. Host-only cookies are
       * exactly what the same-origin proxy needs, and setting a Domain here
       * would break Vercel preview deployments (§2.4.2).
       */
      defaultCookieAttributes: {
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        httpOnly: true,
        path: '/',
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh at most once a day
      additionalFields: {
        supportGrantId: { type: 'string', required: false, input: false },
      },
    },

    databaseHooks: {
      session: {
        update: {
          before: (update, ctx) => {
            const current = ctx?.context.session?.session;
            if (current?.supportGrantId) {
              return Promise.resolve({ data: { ...update, expiresAt: current.expiresAt } });
            }
            return Promise.resolve();
          },
        },
      },
      user: {
        create: {
          /**
           * Every user gets a `user_profile` row (§5.2, §20 Phase 1). It holds
           * the app-owned columns — display name, onboarding state, the
           * denormalized quota counters — which are kept out of Better Auth's
           * `user` table so an upgrade cannot collide with them.
           *
           * Failures are logged and swallowed rather than rethrown, which is
           * the opposite of this codebase's usual instinct and is deliberate.
           * The hook runs *after* the `user` row is committed, so throwing
           * would return an error from `/auth/sign-up/email` for an account
           * that now exists: the address is taken, signing up again fails as a
           * duplicate, and the user is stuck. The read path recreates a missing
           * profile on first use (`loadUserProfile`), so the recoverable
           * outcome is the one worth choosing here.
           */
          after: async (created) => {
            try {
              await ensureUserProfile(db, created.id, created.name);
            } catch (error) {
              reportError(error, {
                feature: 'auth',
                operation: 'create_profile',
                level: 'warning',
                userId: created.id,
              });
            }
          },
        },
      },
    },

    /**
     * A coarse backstop across every auth route; the per-route budgets in
     * `RateLimitGuard` are the real control (§14.2). Both live in this process
     * now, so this is defence in depth rather than a fallback.
     * This matters more than it did under OAuth: `/auth/sign-in/email` is an
     * online password-guessing target in a way an OAuth redirect never was.
     */
    rateLimit: { enabled: true, window: 60, max: 20 },

    telemetry: { enabled: false },
  });
}
