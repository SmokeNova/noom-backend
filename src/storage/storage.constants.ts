export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

/**
 * Fixed multipart part size. Both R2 and Backblaze B2 require a 5 MiB minimum
 * and equal-sized parts except the last, so the client slices the finalized
 * blob at exact 8 MiB boundaries — never at `MediaRecorder` chunk boundaries.
 *
 * This constant is load-bearing for the storage governor: the server mints
 * exactly `ceil(sizeBytes / PART_SIZE)` part URLs per video and refuses any part
 * number beyond that, which is what makes the per-video byte ceiling structural
 * rather than advisory (§2.6.3).
 */
export const PART_SIZE = 8 * 1024 * 1024;

/** S3 hard limit, and the reason `maxVideoBytes` can never be huge. */
export const MAX_PARTS = 10_000;

/** How long a minted upload part URL stays valid. */
export const PART_URL_TTL_SEC = 15 * 60;

/** Playback URL TTL. Shorter for `restricted` videos — the URL is a bearer token. */
export const PLAYBACK_URL_TTL_SEC = 6 * 60 * 60;
export const PLAYBACK_URL_TTL_RESTRICTED_SEC = 60 * 60;

/**
 * Every object key is derived from a server-generated UUID. No user-supplied
 * string ever reaches a key, which closes off path traversal and key collision
 * in one move (§8.1).
 */
export const storageKeys = {
  video: (videoId: string) => `videos/${videoId}/source.mp4`,
  thumbnail: (videoId: string) => `thumbs/${videoId}.jpg`,
  avatar: (userId: string) => `avatars/${userId}.jpg`,
} as const;

/** `ceil(sizeBytes / PART_SIZE)`, clamped to at least one part for a 0-byte declare. */
export function partCountFor(sizeBytes: number): number {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
    throw new RangeError(`sizeBytes must be a non-negative finite number, got ${sizeBytes}`);
  }
  return Math.max(1, Math.ceil(sizeBytes / PART_SIZE));
}
