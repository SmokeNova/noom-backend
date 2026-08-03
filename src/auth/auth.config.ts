import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Env } from '../config/env.schema';
import type { Database } from '../db/database.module';
import * as schema from '../db/schema';
import { ensureUserProfile } from '../users/user-profile.repository';
import { AUTH_BASE_PATH } from './auth.constants';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, hashPassword, verifyPassword } from './password';

const logger = new Logger('AuthDatabaseHooks');

export type Auth = ReturnType<typeof createAuth>;

/** Exactly the env this factory reads — nothing wider, so callers can't guess. */
export type AuthEnv = Pick<Env, 'NODE_ENV' | 'BETTER_AUTH_SECRET' | 'PUBLIC_ORIGIN'>;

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
export function createAuth(db: Database, env: AuthEnv) {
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

      /**
       * We cannot send mail: there is no domain and no transactional email
       * provider, so a verification link would never arrive and every sign-up
       * would dead-end at an unverified account (§7.2.1).
       *
       * The cost is honest and worth stating: an address is not proven to
       * belong to whoever typed it. Nothing in Noom emails other people or
       * trusts `user.email` as an identity claim, so the blast radius is a
       * junk account. Flip this to `true` the day an email provider exists.
       */
      requireEmailVerification: false,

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

      // Straight from sign-up into a session; the alternative is a pointless
      // second round trip given there is no verification step to wait on.
      autoSignIn: true,

      /**
       * No `sendResetPassword`, for the same reason verification is off: with
       * no way to deliver the token, "forgot password" cannot work. Better Auth
       * returns an error from the reset endpoints rather than pretending. The
       * web app should not show a "forgot password?" link yet.
       */
      revokeSessionsOnPasswordReset: true,
    },

    /**
     * No `socialProviders` and no `account.accountLinking`. Credentials are the
     * only sign-in path, so there is nothing to link — and account linking is
     * precisely where the OAuth takeover advisories live (GHSA-g38m-r43w-p2q7).
     * Not configuring it is the strongest form of not being exposed to it.
     */

    advanced: {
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
    },

    databaseHooks: {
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
              logger.error(
                `Failed to create user_profile for ${created.id}; the read path will retry`,
                error instanceof Error ? error.stack : String(error),
              );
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
