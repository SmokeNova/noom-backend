import type { Chapter, TranscriptSegment, transcripts, videos } from '../db/schema';
import { TRANSCRIPT_STALE_MS } from './transcripts.constants';

export type TranscriptRow = typeof transcripts.$inferSelect;
type VideoRow = typeof videos.$inferSelect;

export type TranscriptStatus = VideoRow['transcriptStatus'];

/**
 * What both the owner's page and the watch page read.
 *
 * The status lives on the *video* and the content lives on the *transcript*, so
 * this is the one shape that carries both — a caller should never have to fetch
 * two things and work out which combination means "generating".
 */
export interface TranscriptResponse {
  videoId: string;
  status: TranscriptStatus;
  /** Machine code for the last failure, or null. Never the provider's own text. */
  error: string | null;
  transcript: {
    language: string | null;
    text: string;
    segments: TranscriptSegment[];
    chapters: Chapter[];
    model: string | null;
    createdAt: string;
  } | null;
}

/**
 * Reports a `generating` row that has outlived `TRANSCRIPT_STALE_MS` as
 * `failed`, so the UI offers a retry instead of a spinner nothing will ever
 * stop (§12.4 point 2).
 *
 * A **read-time** derivation rather than a write, deliberately. Making the read
 * repair the row would put an `UPDATE` on the path the watch page takes on every
 * render — a write per pageview against a database billed by wall-clock
 * compute time (§2.3). The row is corrected the next time generation is started
 * for that video, which is the only moment the correction changes anything.
 */
export function effectiveStatus(row: VideoRow, now: Date = new Date()): TranscriptStatus {
  if (row.transcriptStatus !== 'generating') return row.transcriptStatus;
  if (!row.transcriptStartedAt) return 'failed';
  return now.getTime() - row.transcriptStartedAt.getTime() > TRANSCRIPT_STALE_MS
    ? 'failed'
    : 'generating';
}

export function toTranscriptResponse(
  video: VideoRow,
  transcript: TranscriptRow | null,
  now: Date = new Date(),
): TranscriptResponse {
  const status = effectiveStatus(video, now);

  return {
    videoId: video.id,
    status,
    error:
      status === 'failed'
        ? // A row that went stale carries no `transcript_error`, because nothing
          // ever got far enough to write one.
          (video.transcriptError ?? 'timed_out')
        : null,
    transcript:
      status === 'ready' && transcript
        ? {
            language: transcript.language,
            text: transcript.text,
            segments: transcript.segments,
            chapters: transcript.chapters ?? [],
            model: transcript.model,
            createdAt: transcript.createdAt.toISOString(),
          }
        : null,
  };
}
