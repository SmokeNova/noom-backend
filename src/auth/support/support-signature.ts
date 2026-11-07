import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_SUPPORT_PATH = /^\/admin\/v1\/users\/[a-zA-Z0-9_-]{1,128}\/impersonate$/;
export const SUPPORT_LINK_SECONDS = 60;
export const SUPPORT_SESSION_SECONDS = 20 * 60;
const SIGNATURE_WINDOW_SECONDS = 60;
const HEX_256 = /^[a-f0-9]{64}$/;

export function sha256(value: Buffer | string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function verifySupportSignature(
  secret: string,
  path: string,
  body: Buffer,
  timestamp: string | undefined,
  nonce: string | undefined,
  signature: string | undefined,
  now: number,
): boolean {
  if (
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(now / 1000) - Number(timestamp)) > SIGNATURE_WINDOW_SECONDS ||
    !nonce ||
    !/^[a-f0-9]{32}$/.test(nonce) ||
    !signature ||
    !HEX_256.test(signature)
  ) {
    return false;
  }

  const message = ['POST', path, timestamp, nonce, sha256(body)].join('\n');
  const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
