import type { Request } from 'express';

/**
 * The client's IP as seen through the same-origin proxy.
 *
 * The Next.js Route Handler sets `x-real-ip` to the first entry of the incoming
 * `x-forwarded-for` (§2.4.2), so that header is the most trustworthy thing
 * available here. `req.ip` is the *proxy's* address and would collapse every
 * caller into one rate-limit bucket — which is exactly the bug this function
 * exists to prevent.
 */
export function getClientIp(req: Request): string {
  const realIp = header(req, 'x-real-ip');
  if (realIp) return realIp;

  const forwarded = header(req, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  return req.ip ?? 'unknown';
}

function header(req: Request, name: string): string | undefined {
  const value = req.headers[name];
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}
