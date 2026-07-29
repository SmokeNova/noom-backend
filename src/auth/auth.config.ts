import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Env } from '../config/env.schema';
import type { Database } from '../db/database.module';
import * as schema from '../db/schema';

export type Auth = ReturnType<typeof createAuth>;

/** Exactly the env this factory reads — nothing wider, so callers can't guess. */
export type AuthEnv = Pick<
  Env,
  | 'NODE_ENV'
  | 'BETTER_AUTH_SECRET'
  | 'PUBLIC_ORIGIN'
  | 'BETTER_AUTH_BASE_PATH'
  | 'GOOGLE_CLIENT_ID'
  | 'GOOGLE_CLIENT_SECRET'
  | 'GITHUB_CLIENT_ID'
  | 'GITHUB_CLIENT_SECRET'
>;

/**
 * Better Auth lives inside NestJS because NestJS owns the database — that is
 * what makes `videos.owner_id → user.id` a real foreign key instead of a
 * cross-service join (§7.1).
 */
export function createAuth(db: Database, env: AuthEnv) {
  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    };
  }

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
     * The origin the BROWSER uses, not this deployment's hostname. Better Auth
     * builds OAuth callback URLs from it and they must be publicly reachable —
     * see §2.4.2. Register the redirect URI against *this* origin with Google.
     */
    baseURL: env.PUBLIC_ORIGIN,
    basePath: env.BETTER_AUTH_BASE_PATH,
    trustedOrigins: [env.PUBLIC_ORIGIN],

    // OAuth only. No password storage, no reset flow, no credential stuffing,
    // and nothing to deliver by email — which matters because without a domain
    // we cannot send transactional mail to other people (§7.2.1).
    emailAndPassword: { enabled: false },

    socialProviders,

    account: {
      accountLinking: {
        // Linking Google and GitHub for the same person is desirable; linking on
        // an *unverified* provider email is CVE-shaped (GHSA-g38m-r43w-p2q7).
        // An empty `trustedProviders` means Better Auth requires the incoming
        // provider to have verified the address before it will link.
        enabled: true,
        trustedProviders: [],
        allowDifferentEmails: false,
      },
    },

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

    // A per-instance backstop only. Serverless invocations do not share memory,
    // so the real limits are the Upstash-backed ones in `RateLimitGuard` (§14.2).
    rateLimit: { enabled: true, window: 60, max: 20 },

    telemetry: { enabled: false },
  });
}
