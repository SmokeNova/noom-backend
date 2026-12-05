import { APIError, type BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint, createAuthMiddleware } from 'better-auth/api';
import { deleteSessionCookie, setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';
import { SUPPORT_SESSION_SECONDS } from './support-signature';
import type { SupportSignInService } from './support-sign-in.service';

const REDEEM_PATH = '/support/redeem';
const EXIT_PATH = '/support/exit';

export function supportAuthPlugin(origin: string, support: SupportSignInService | undefined) {
  return {
    id: 'noom-support-auth',
    endpoints: {
      redeemSupportLink: createAuthEndpoint(
        REDEEM_PATH,
        {
          method: 'POST',
          requireHeaders: true,
          body: z.strictObject({ code: z.string().regex(/^[a-zA-Z0-9_-]{43}$/) }),
        },
        async (ctx) => {
          ctx.setHeader('Cache-Control', 'no-store');
          if (!support?.secret) throw APIError.fromStatus('NOT_FOUND');
          assertOrigin(ctx.headers, origin);

          // Read directly so checking a stale cookie cannot emit an expiration
          // cookie that might overwrite the newly signed cookie on this response.
          const token = await ctx.getSignedCookie(
            ctx.context.authCookies.sessionToken.name,
            ctx.context.secret,
          );
          const existing = token && (await ctx.context.internalAdapter.findSession(token));
          if (existing && existing.session.expiresAt > new Date()) {
            throw APIError.from('CONFLICT', {
              code: 'SUPPORT_BROWSER_SIGNED_IN',
              message: 'Open the link in a private window.',
            });
          }

          const grant = await support.claim(ctx.body.code);
          const user = grant && (await ctx.context.internalAdapter.findUserById(grant.userId));
          if (!grant || !user?.emailVerified || !(await support.eligible(grant.userId))) {
            throw APIError.from('UNAUTHORIZED', {
              code: 'SUPPORT_LINK_INVALID',
              message: 'This support link is invalid, expired, or already used.',
            });
          }

          const session = await ctx.context.internalAdapter.createSession(
            user.id,
            true,
            {
              supportGrantId: grant.id,
              expiresAt: new Date(Date.now() + SUPPORT_SESSION_SECONDS * 1000),
            },
            true,
          );
          if (!session) throw APIError.fromStatus('INTERNAL_SERVER_ERROR');
          try {
            await support.started(grant);
          } catch (error) {
            await ctx.context.internalAdapter.deleteSession(session.token);
            throw error;
          }

          await setSessionCookie(ctx, { session, user }, true);
          return ctx.json({ success: true });
        },
      ),
      exitSupportSession: createAuthEndpoint(
        EXIT_PATH,
        { method: 'POST', requireHeaders: true },
        async (ctx) => {
          ctx.setHeader('Cache-Control', 'no-store');
          assertOrigin(ctx.headers, origin);
          const token = await ctx.getSignedCookie(
            ctx.context.authCookies.sessionToken.name,
            ctx.context.secret,
          );
          const current = token && (await ctx.context.internalAdapter.findSession(token));
          if (current) {
            const grantId: unknown = current.session.supportGrantId;
            if (!support || typeof grantId !== 'string') throw APIError.fromStatus('FORBIDDEN');
            await support.exit(current.session.id, grantId);
          }
          deleteSessionCookie(ctx);
          return ctx.json({ success: true });
        },
      ),
    },
    hooks: {
      before: [
        {
          // The Nest guards protect product endpoints. Better Auth has its own
          // router, including GET verification links and session-management APIs.
          matcher: ({ path, request }) =>
            Boolean(
              path &&
              path !== REDEEM_PATH &&
              path !== EXIT_PATH &&
              (path !== '/get-session' || request),
            ),
          handler: createAuthMiddleware(async (ctx) => {
            const token = await ctx.getSignedCookie(
              ctx.context.authCookies.sessionToken.name,
              ctx.context.secret,
            );
            const current = token && (await ctx.context.internalAdapter.findSession(token));
            if (
              current &&
              current.session.expiresAt > new Date() &&
              current.session.supportGrantId
            ) {
              throw APIError.from('FORBIDDEN', {
                code: 'SUPPORT_READ_ONLY',
                message: 'This support session is read-only.',
              });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

function assertOrigin(headers: Headers | undefined, origin: string) {
  if (headers?.get('origin') !== origin || headers.get('sec-fetch-site') === 'cross-site') {
    throw APIError.fromStatus('FORBIDDEN');
  }
}
