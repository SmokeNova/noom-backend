import type { Chapter, TranscriptSegment } from '../db/schema';

export const TRANSCRIPTION_PROVIDER = Symbol('TRANSCRIPTION_PROVIDER');

export interface TranscriptionRequest {
  /** Audio only, already extracted in the browser. Never a video container. */
  audio: Buffer;
  /** `audio/ogg`, `audio/wav`, … — validated against the allow-list before it gets here. */
  mimeType: string;
  /** The recording's real length, used to bound every timestamp that comes back. */
  durationMs: number;
}

export interface TranscriptionResult {
  /** BCP-47-ish, whatever the model reports. Advisory — nothing branches on it. */
  language: string | null;
  segments: TranscriptSegment[];
  chapters: Chapter[];
  summary: string | null;
  /** A *suggestion*. Never written over a title the user typed (§12.3). */
  title: string | null;
  /** The exact model that produced this, stored on the row for provenance. */
  model: string;
}

/**
 * The one seam between this codebase and a hosted language model.
 *
 * Same shape and same reasoning as `StorageProvider` (§18): every candidate —
 * Gemini, an OpenAI-compatible endpoint, a local Whisper — takes audio and
 * returns text with timings, so keeping the provider's request shape in one
 * adapter makes switching a new file plus an env change. It matters more here
 * than for storage, because this is the part of the project whose vendor is
 * most likely to change: `IMPLEMENTATION_PLAN.md` §12 specified Puter.js and was
 * superseded before a line of it was written.
 *
 * **`enabled` is part of the port, not a detail of the adapter.** With no API
 * key configured the whole feature is off, and every caller has to be able to
 * say so *before* doing work — the alternative is extracting audio, uploading
 * it and then discovering there was never anywhere to send it.
 */
export interface TranscriptionProvider {
  readonly enabled: boolean;
  /** The model id reported to callers and stored on the transcript row. */
  readonly model: string;
  /**
   * One call in, everything out. Rejects with `TranscriptionError` carrying one
   * of the codes stored in `videos.transcript_error`.
   */
  transcribe(request: TranscriptionRequest): Promise<TranscriptionResult>;
}

export type TranscriptionErrorCode =
  'ai_disabled' | 'too_large' | 'provider_error' | 'timed_out' | 'unusable_output';

export class TranscriptionError extends Error {
  constructor(
    readonly code: TranscriptionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'TranscriptionError';
  }
}
