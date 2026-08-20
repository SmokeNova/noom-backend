import type { VideoRow } from '../videos/video.response';
import type { AccessRole } from './access-result';

/** The deliberately narrow response returned to a viewer holding a public link. */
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
  playbackUrl: string | null;
  owner: { name: string; initials: string; avatarUrl: string | null };
  viewCount: number;
  hasTranscript: boolean;
  summary: string | null;
  allowDownload: boolean;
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
    hasTranscript: row.transcriptStatus === 'ready',
    summary: row.transcriptStatus === 'ready' ? row.summary : null,
    allowDownload: row.allowDownload,
    role,
  };
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return '?';
  return parts.map((part) => [...part][0]?.toUpperCase() ?? '').join('');
}
