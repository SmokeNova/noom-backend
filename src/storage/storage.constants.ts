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
  /**
   * The extension follows the container the browser actually produced, which is
   * not always MP4: Chrome and Safari record H.264/MP4, Firefox records VP9/WebM
   * (§6.4). It is `ext`, not a filename — the value is derived from the
   * server-validated mime type, never from anything the client names.
   */
  video: (videoId: string, ext: VideoExtension) => `videos/${videoId}/source.${ext}`,
  thumbnail: (videoId: string) => `thumbs/${videoId}.jpg`,
  avatar: (userId: string) => `avatars/${userId}.jpg`,
} as const;

export type VideoExtension = 'mp4' | 'webm';

/**
 * The only containers an upload may declare, and the extension each maps to.
 *
 * An allow-list rather than a parse: `mimeType` reaches us from the browser, is
 * stored on the row, and is echoed back as a `Content-Type` on playback — so it
 * is a value that ends up in a response header, and those are not derived from
 * untrusted input. Codec parameters (`;codecs=avc1.42E01E,mp4a.40.2`) are
 * stripped before the lookup.
 */
const VIDEO_CONTAINERS: Record<string, VideoExtension> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

export function videoExtensionFor(mimeType: string): VideoExtension | null {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  return VIDEO_CONTAINERS[base] ?? null;
}

/** `ceil(sizeBytes / PART_SIZE)`, clamped to at least one part for a 0-byte declare. */
export function partCountFor(sizeBytes: number): number {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
    throw new RangeError(`sizeBytes must be a non-negative finite number, got ${sizeBytes}`);
  }
  return Math.max(1, Math.ceil(sizeBytes / PART_SIZE));
}

/**
 * The exact byte count of part `partNumber` of an upload of `sizeBytes`.
 *
 * Every part is `PART_SIZE` except the last, which is the remainder — that is
 * not our convention, it is what R2 and B2 require (equal parts except the
 * last). Because the sizes are derivable, the server can sign each part URL to
 * its exact length without the client telling it anything, and the client
 * slicing at the same boundaries is the only way the signature can match.
 */
export function partSizeFor(sizeBytes: number, partNumber: number): number {
  const partCount = partCountFor(sizeBytes);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > partCount) {
    throw new RangeError(`partNumber ${partNumber} is outside 1..${partCount}`);
  }
  return partNumber < partCount ? PART_SIZE : sizeBytes - (partCount - 1) * PART_SIZE;
}
