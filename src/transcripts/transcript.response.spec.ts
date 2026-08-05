import { describe, expect, it } from 'vitest';
import { videoRow } from '../../test/fixtures';
import { effectiveStatus, toTranscriptResponse } from './transcript.response';
import { TRANSCRIPT_STALE_MS } from './transcripts.constants';

const NOW = new Date('2026-08-04T12:00:00Z');
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000);

describe('effectiveStatus', () => {
  it.each(['none', 'ready', 'failed'] as const)('passes %s through unchanged', (status) => {
    expect(effectiveStatus(videoRow({ transcriptStatus: status }), NOW)).toBe(status);
  });

  it('keeps a run that started recently as generating', () => {
    const row = videoRow({ transcriptStatus: 'generating', transcriptStartedAt: minutesAgo(2) });

    expect(effectiveStatus(row, NOW)).toBe('generating');
  });

  /**
   * §12.4 point 2, made worse by moving generation server-side: it no longer
   * dies when the tab closes, it dies when the *process* restarts. Without this
   * the UI shows a spinner nothing will ever stop.
   */
  it('reports a run older than the stale window as failed', () => {
    const row = videoRow({
      transcriptStatus: 'generating',
      transcriptStartedAt: new Date(NOW.getTime() - TRANSCRIPT_STALE_MS - 1),
    });

    expect(effectiveStatus(row, NOW)).toBe('failed');
  });

  /** A `generating` row with no start time cannot be aged, so it is already lost. */
  it('reports generating with no start time as failed', () => {
    const row = videoRow({ transcriptStatus: 'generating', transcriptStartedAt: null });

    expect(effectiveStatus(row, NOW)).toBe('failed');
  });
});

describe('toTranscriptResponse', () => {
  const transcript = {
    videoId: videoRow().id,
    language: 'en',
    text: 'Hello there',
    segments: [{ start: 0, end: 1, text: 'Hello there' }],
    chapters: [{ start: 0, title: 'Intro' }],
    model: 'gemini-3.6-flash',
    generatedBy: 'user_1',
    createdAt: new Date('2026-08-04T11:00:00Z'),
  };

  it('carries the document when the status is ready', () => {
    const response = toTranscriptResponse(videoRow({ transcriptStatus: 'ready' }), transcript, NOW);

    expect(response.status).toBe('ready');
    expect(response.error).toBeNull();
    expect(response.transcript?.segments).toHaveLength(1);
  });

  /**
   * The column is written on every row and read by nobody outside this process.
   * Which model produced a transcript is an operational detail — useful when a
   * provider changes or a batch turns out badly, and none of the app's business.
   */
  it('does not tell the caller which model produced it', () => {
    const response = toTranscriptResponse(videoRow({ transcriptStatus: 'ready' }), transcript, NOW);

    expect(response.transcript).not.toHaveProperty('model');
    expect(JSON.stringify(response)).not.toContain('gemini');
  });

  /**
   * A row that went stale never got far enough to write a code, so the response
   * supplies the one that describes what happened rather than a null the UI
   * would have to invent a sentence for.
   */
  it('reports a stale run as timed_out', () => {
    const response = toTranscriptResponse(
      videoRow({ transcriptStatus: 'generating', transcriptStartedAt: minutesAgo(30) }),
      null,
      NOW,
    );

    expect(response).toMatchObject({ status: 'failed', error: 'timed_out', transcript: null });
  });

  it('passes a recorded failure code through', () => {
    const response = toTranscriptResponse(
      videoRow({ transcriptStatus: 'failed', transcriptError: 'no_speech' }),
      null,
      NOW,
    );

    expect(response.error).toBe('no_speech');
  });

  /**
   * `ready` and a missing row is a delete that raced a read. Answering with the
   * status alone is right — inventing an empty transcript would be worse.
   */
  it('withholds the document when the row is gone', () => {
    const response = toTranscriptResponse(videoRow({ transcriptStatus: 'ready' }), null, NOW);

    expect(response.transcript).toBeNull();
  });
});
