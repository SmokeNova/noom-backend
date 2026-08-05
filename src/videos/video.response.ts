import type { videos } from '../db/schema';
import { effectiveStatus } from '../transcripts/transcript.response';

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
  /**
   * The sharing settings the owner's share sheet renders (§9.1). Only ever sent
   * on an owner-scoped read — `WatchResponse` is what a viewer gets, and it
   * carries the two flags that change what *they* may do and nothing else.
   */
  allowComments: boolean;
  allowDownload: boolean;
  expiresAt: string | null;
  /**
   * Whether a password is set — never the hash, and never the password. The
   * share sheet needs to render a toggle, which is one bit, and one bit is all
   * that leaves this process.
   */
  hasPassword: boolean;
  viewCount: number;
  uniqueViewCount: number;
  commentCount: number;
  folderId: string | null;

  /**
   * The AI block (§12). Enough for the library card to show a "Transcript" chip
   * and for the owner's page to render the right panel, without a second call
   * per video — the transcript's *contents* are a separate read, because they
   * are two orders of magnitude larger than everything else here.
   *
   * `transcriptStatus` is the **derived** status, not the column: a `generating`
   * row whose process died reads as `failed` here, so the library never shows a
   * spinner that nothing will stop.
   */
  transcriptStatus: VideoRow['transcriptStatus'];
  transcriptError: string | null;
  summary: string | null;
  /** The AI's suggested title, until the owner accepts or dismisses it (§12.3). */
  aiTitleSuggested: string | null;

  createdAt: string;
  updatedAt: string;
}

export function toVideoResponse(
  row: VideoRow,
  thumbnailUrl: string | null,
  playbackUrl: string | null = null,
): VideoResponse {
  const transcriptStatus = effectiveStatus(row);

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
    allowComments: row.allowComments,
    allowDownload: row.allowDownload,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    hasPassword: row.passwordHash !== null,
    viewCount: row.viewCount,
    uniqueViewCount: row.uniqueViewCount,
    commentCount: row.commentCount,
    folderId: row.folderId,
    transcriptStatus,
    transcriptError: transcriptStatus === 'failed' ? (row.transcriptError ?? 'timed_out') : null,
    summary: row.summary,
    aiTitleSuggested: row.aiTitleSuggested,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
