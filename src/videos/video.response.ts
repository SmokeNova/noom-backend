import type { videos } from '../db/schema';

export type VideoRow = typeof videos.$inferSelect;

/**
 * What the web app sees. Deliberately not the row.
 *
 * Three columns never leave this process: `passwordHash` (obviously),
 * `storageKey` and `uploadId`. The keys are the one thing standing between a
 * private bucket and a caller who can ask us to sign arbitrary objects, and a
 * client that has never seen a key cannot be tricked into sending one back.
 */
export interface VideoResponse {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: VideoRow['status'];
  visibility: VideoRow['visibility'];
  durationMs: number;
  sizeBytes: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  recordingMode: string | null;
  hasAudio: boolean;
  /** Presigned GET, or null until the poster frame has been uploaded (§8.3). */
  thumbnailUrl: string | null;
  /**
   * Presigned GET for the recording itself, or null.
   *
   * Null on the **list** endpoint by design, and null for anything not `ready`.
   * A playback URL is a bearer token for the object (§15.1) — minting ten of
   * them into the library's HTML so that at most one might be clicked would put
   * nine unnecessary six-hour grants on the page. The single-video read is where
   * playback is actually about to happen, so that is where it is signed.
   */
  playbackUrl: string | null;
  viewCount: number;
  commentCount: number;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toVideoResponse(
  row: VideoRow,
  thumbnailUrl: string | null,
  playbackUrl: string | null = null,
): VideoResponse {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    status: row.status,
    visibility: row.visibility,
    durationMs: row.durationMs,
    sizeBytes: row.sizeBytes,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    recordingMode: row.recordingMode,
    hasAudio: row.hasAudio,
    thumbnailUrl,
    playbackUrl,
    viewCount: row.viewCount,
    commentCount: row.commentCount,
    folderId: row.folderId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
