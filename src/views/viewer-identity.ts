import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { ANON_ID_COOKIE, cookieOptions, readCookie, setCookie } from '../common/cookies';
import { getClientIp } from '../common/client-ip';
import { generateAnonId } from '../common/ids';

/** A year. Long enough that "unique viewers" means something across a week. */
export const ANON_ID_TTL_SEC = 365 * 24 * 60 * 60;

export interface ViewerIdentity {
  /** The signed-in viewer, or null. */
  userId: string | null;
  /**
   * The stable anonymous id, always present. Kept even for a signed-in viewer
   * so that dedupe still works if they sign out mid-session.
   */
  anonId: string;
  ipHash: string | null;
  country: string | null;
}

/**
 * Who is watching, in the only terms this system is willing to store (§11.1).
 *
 * **No raw IP is ever written.** What goes on the row is
 * `sha256(ip + salt + today)`, which is enough to notice one address opening
 * fifty sessions and useless the day after — the salt is fixed but the date
 * component rotates, so a hash cannot be matched against tomorrow's traffic and
 * an old row cannot be reversed by rehashing a candidate address against a
 * current query. With no `IP_HASH_SALT` configured (development only; it is
 * required in production) the hash is simply omitted rather than computed with
 * an empty salt, which would be worse than nothing.
 */
export function resolveViewer(
  req: Request,
  res: Response,
  userId: string | null,
  salt: string | undefined,
  secureCookies: boolean,
): ViewerIdentity {
  let anonId = readCookie(req, ANON_ID_COOKIE);

  if (!anonId || !isUuid(anonId)) {
    anonId = generateAnonId();
    setCookie(res, ANON_ID_COOKIE, anonId, cookieOptions(secureCookies, ANON_ID_TTL_SEC));
  }

  return {
    userId,
    anonId,
    ipHash: salt ? hashIp(getClientIp(req), salt) : null,
    country: countryOf(req),
  };
}

export function hashIp(ip: string, salt: string, now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return createHash('sha256').update(`${ip}${salt}${day}`).digest('hex');
}

/**
 * The two headers an edge might have set. `cf-ipcountry` is what §11.1 named,
 * from a Cloudflare deployment that never happened; `x-vercel-ip-country` is
 * what the web app's own platform sets, and it survives the proxy because the
 * proxy forwards everything that is not hop-by-hop.
 *
 * Neither is present locally, so `country` is null in development — which is
 * correct, not broken.
 */
function countryOf(req: Request): string | null {
  const raw = req.headers['cf-ipcountry'] ?? req.headers['x-vercel-ip-country'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;

  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
