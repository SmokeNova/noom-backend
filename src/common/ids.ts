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

/**
 * A video's primary key, generated here rather than by the column default.
 *
 * The object key is `videos/{id}/source.{ext}` (§8.1), so the id has to exist
 * before the row does — otherwise the insert would have to be followed by an
 * update to write the key, and a crash between the two would leave a row whose
 * bytes have nowhere to go.
 */
export function generateVideoId(): string {
  return randomUUID();
}

/**
 * A per-recipient invite token (§9.3, as amended).
 *
 * The same length and alphabet as a slug, and for the same reason: this **is**
 * the credential for a `restricted` video, so it has to be unguessable on its
 * own. It replaces resolving a grant against an email address, which stopped
 * being sound the day email verification was switched off.
 */
export function generateInviteToken(): string {
  return randomId(SLUG_LENGTH);
}

/** Stable anonymous viewer id, stored in an httpOnly cookie (§11.1). */
export function generateAnonId(): string {
  return randomUUID();
}
