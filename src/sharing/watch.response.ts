import type { AccessRole } from './access-result';
import type { VideoRow } from '../videos/video.response';

/**
 * What a **viewer** sees. Strictly less than `VideoResponse`.
 *
 * The differences are the point of having a second shape rather than reusing the
 * owner's: no `status`, no `sizeBytes`, no `expiresAt`, no `hasPassword`, no
 * `uniqueViewCount`. None of those are secrets exactly, and that is the trap —
 * each is a small fact about the owner's library that a stranger with a link has
 * no business assembling. What is here is what the page renders.
 */
export interface WatchResponse {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  durationMs: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  createdAt: string;

  thumbnailUrl: string | null;
  /** Presigned GET, minted only after `VideoAccessGuard` allowed this caller. */
  playbackUrl: string | null;

  /**
   * `avatarUrl` is a presigned GET, or null for an owner who has not set a
   * picture — in which case the page renders `initials`, which is why both are
   * sent rather than one being derived from the other's absence.
   *
   * This is the only thing about the owner a viewer learns, and it is the same
   * thing the Settings page warns it will be: a name and a face on every video
   * they share.
   */
  owner: { name: string; initials: string; avatarUrl: string | null };

  viewCount: number;
  commentCount: number;

  /**
   * Whether there is a transcript to fetch, and the AI summary if there is one.
   *
   * A boolean rather than the status: `generating` and `failed` are the owner's
   * business, and telling a viewer that a transcript is being made for a video
   * they are watching is a fact about someone else's activity. The contents come
   * from `GET /watch/:slug/transcript`, behind the same guard as this response.
   */
  hasTranscript: boolean;
  summary: string | null;

  allowDownload: boolean;
  /** The owner's setting. Whether *you* may post is `canComment`. */
  allowComments: boolean;
  /**
   * `allowComments` **and** the caller is someone who may post: signed in, and
   * not merely a `viewer` grant (§10.2). Computed here so the web app never has
   * to re-derive a permission from parts.
   */
  canComment: boolean;
  /** `owner` unlocks the edit affordances the watch page links back to. */
  role: AccessRole;
}

export function toWatchResponse(
  row: VideoRow,
  owner: { name: string; avatarUrl: string | null },
  role: AccessRole,
  urls: { thumbnailUrl: string | null; playbackUrl: string | null },
): WatchResponse {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    durationMs: row.durationMs,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    createdAt: row.createdAt.toISOString(),
    thumbnailUrl: urls.thumbnailUrl,
    playbackUrl: urls.playbackUrl,
    owner: { name: owner.name, initials: initialsOf(owner.name), avatarUrl: owner.avatarUrl },
    viewCount: row.viewCount,
    commentCount: row.commentCount,
    hasTranscript: row.transcriptStatus === 'ready',
    summary: row.transcriptStatus === 'ready' ? row.summary : null,
    allowDownload: row.allowDownload,
    allowComments: row.allowComments,
    canComment: row.allowComments && (role === 'owner' || role === 'commenter'),
    role,
  };
}

/**
 * "Maya Kern" → "MK". Two words at most, first letter each; a single word gives
 * one letter rather than two from the same word, which reads as a typo.
 */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return '?';
  return parts.map((p) => [...p][0]?.toUpperCase() ?? '').join('');
}
