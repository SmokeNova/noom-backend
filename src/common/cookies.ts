import type { CookieOptions, Request, Response } from 'express';

/**
 * Reading and writing the two cookies this API sets for itself.
 *
 * Deliberately **not** `cookie-parser`. Express 5 gives us `res.cookie()` for
 * free, so the only thing a dependency would add is `req.cookies` — a `split(';')`
 * and a `decodeURIComponent`, below — in exchange for a package in the tree and a
 * global middleware every route pays for. Better Auth already parses the session
 * cookie out of the raw headers for the same reason.
 *
 * Both cookies reach the browser through the Next.js proxy, which rebuilds
 * `Set-Cookie` from `getSetCookie()` (§2.4.2). That hop is what makes them
 * host-only and first-party, exactly as it does for the session cookie — and it
 * is why nothing here sets a `domain`.
 */

/** Prefix of the per-video password cookie: `vpw_<videoId>` (§9.4). */
export const VIDEO_PASSWORD_COOKIE_PREFIX = 'vpw_';

/** The stable anonymous viewer id (§11.1). Never an IP, and never readable by JS. */
export const ANON_ID_COOKIE = 'noom_anon';

export function videoPasswordCookieName(videoId: string): string {
  return `${VIDEO_PASSWORD_COOKIE_PREFIX}${videoId}`;
}

/**
 * Parses the request's `Cookie` header into a map.
 *
 * A malformed pair is skipped rather than throwing: cookies arrive from a
 * browser that may be carrying anything a previous deployment set, and one
 * undecodable value must not 500 a whole request.
 */
export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};

  const out: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const eq = pair.indexOf('=');
    if (eq < 1) continue;

    const name = pair.slice(0, eq).trim();
    const raw = pair.slice(eq + 1).trim();
    if (!name || name in out) continue; // First wins, as browsers intend.

    try {
      out[name] = decodeURIComponent(raw);
    } catch {
      out[name] = raw;
    }
  }
  return out;
}

export function readCookie(req: Request, name: string): string | undefined {
  return parseCookies(req)[name];
}

/**
 * The attributes every cookie this API sets shares.
 *
 * `httpOnly` because neither value is any use to page scripts and both are
 * credentials of a sort; `sameSite: 'lax'` because a watch link followed from
 * Slack is a top-level navigation and must arrive with the cookie attached;
 * `secure` off in development only, since localhost is not HTTPS and a `Secure`
 * cookie there is simply dropped.
 */
export function cookieOptions(secure: boolean, maxAgeSec: number): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: maxAgeSec * 1000,
  };
}

export function setCookie(
  res: Response,
  name: string,
  value: string,
  options: CookieOptions,
): void {
  res.cookie(name, value, options);
}
