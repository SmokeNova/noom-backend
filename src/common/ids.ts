import { randomBytes, randomUUID } from 'node:crypto';

/**
 * URL-safe alphabet, 64 characters so a byte maps to a character with no
 * modulo bias. Chosen over pulling in `nanoid`: v5 is ESM-only with a CJS build
 * that has since been dropped, and this is the entire feature we needed.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Public video slug length. 22 chars of a 64-char alphabet ≈ 132 bits. */
export const SLUG_LENGTH = 22;

export function randomId(length: number): string {
  if (!Number.isInteger(length) || length < 1) {
    throw new RangeError(`randomId length must be a positive integer, got ${length}`);
  }

  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    // 64 divides 256 exactly, so masking the low 6 bits is uniform.
    out += ALPHABET[bytes[i] & 0x3f];
  }
  return out;
}

/**
 * The public identifier for a video. Never the row's uuid — that would make
 * every video enumerable from any one shared link (§15.1).
 */
export function generateSlug(): string {
  return randomId(SLUG_LENGTH);
}

/** Stable anonymous viewer id, stored in an httpOnly cookie (§11.1). */
export function generateAnonId(): string {
  return randomUUID();
}
