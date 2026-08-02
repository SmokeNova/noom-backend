export const AUTH_INSTANCE = Symbol('AUTH_INSTANCE');

/**
 * The path **this process** serves auth on — the post-proxy path, not the one
 * the browser calls.
 *
 * The browser requests `/api/auth/*` on the web origin, the Next.js proxy
 * strips `/api`, and this API receives `/auth/*`.
 *
 * A constant rather than an env var, because three places must agree on it and
 * no two of them can be changed independently:
 *
 *  1. Better Auth's `basePath`, which is what its router matches against;
 *  2. `AuthController`'s route prefix, which is what Nest matches against;
 *  3. the body-parser skip in `bootstrap.ts` — Better Auth reads the raw request
 *     stream, so a consumed body hangs the handler.
 *
 * Two of those are code, so a configurable value could only ever be set to
 * `/auth` anyway; making it settable would advertise a knob whose every other
 * position is broken. It changes if and only if the web app's proxy rewrite
 * changes, which is a code change on both sides.
 */
export const AUTH_BASE_PATH = '/auth';

/** Where `req.user` is parked once a guard has resolved the session. */
export const REQUEST_USER_KEY = 'user' as const;
