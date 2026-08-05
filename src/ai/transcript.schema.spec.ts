import { describe, expect, it } from 'vitest';
import {
  MAX_CHAPTERS,
  MAX_SEGMENTS,
  MAX_TRANSCRIPT_TEXT_BYTES,
  normalize,
  transcriptionResponseSchema,
} from './transcript.schema';

const response = (over: Record<string, unknown> = {}) => ({
  language: 'en',
  segments: [{ start: 0, end: 2, text: 'Hello' }],
  chapters: [{ start: 0, title: 'Intro' }],
  summary: 'A summary.',
  title: 'A title',
  ...over,
});

describe('transcriptionResponseSchema', () => {
  it('accepts a well-formed response', () => {
    expect(transcriptionResponseSchema.safeParse(response()).success).toBe(true);
  });

  /**
   * §13.4: "validate every segment against a Zod schema; reject on any mismatch
   * (don't coerce)". A repaired segment is one nobody can trace back to what the
   * model actually said.
   */
  it.each([
    ['a string where a number belongs', { segments: [{ start: '0', end: 2, text: 'Hi' }] }],
    ['a negative start', { segments: [{ start: -1, end: 2, text: 'Hi' }] }],
    ['a missing field', { segments: [{ start: 0, text: 'Hi' }] }],
    ['an empty text', { segments: [{ start: 0, end: 2, text: '' }] }],
    ['a non-finite number', { segments: [{ start: 0, end: Infinity, text: 'Hi' }] }],
    ['an unknown key', { segments: [{ start: 0, end: 2, text: 'Hi', confidence: 0.9 }] }],
  ])('rejects %s rather than coercing it', (_label, over) => {
    expect(transcriptionResponseSchema.safeParse(response(over)).success).toBe(false);
  });

  it('refuses more than the segment and chapter caps', () => {
    const segment = { start: 0, end: 1, text: 'x' };
    const chapter = { start: 0, title: 'x' };

    expect(
      transcriptionResponseSchema.safeParse(
        response({ segments: Array.from({ length: MAX_SEGMENTS + 1 }, () => segment) }),
      ).success,
    ).toBe(false);

    expect(
      transcriptionResponseSchema.safeParse(
        response({ chapters: Array.from({ length: MAX_CHAPTERS + 1 }, () => chapter) }),
      ).success,
    ).toBe(false);
  });

  /** Silence is a valid answer, and it has to survive the parse to be reported. */
  it('accepts an empty result with null metadata', () => {
    const parsed = transcriptionResponseSchema.safeParse({
      language: null,
      segments: [],
      chapters: [],
      summary: null,
      title: null,
    });

    expect(parsed.success).toBe(true);
  });
});

describe('normalize', () => {
  const parse = (over: Record<string, unknown>) =>
    transcriptionResponseSchema.parse(response(over));

  /**
   * §13.4's "verify start/end fall within 0..durationMs". Clamping rather than
   * rejecting, because a model rounding 299.6 up to 300.2 is ordinary and losing
   * the transcript over it would fail the common case to punish the rare one.
   */
  it('pulls an overshooting end back to the recording length', () => {
    const { segments } = normalize(
      parse({ segments: [{ start: 9, end: 11, text: 'Hi' }] }),
      10_000,
    );

    expect(segments).toEqual([{ start: 9, end: 10, text: 'Hi' }]);
  });

  it('drops a segment that starts past the end of the recording', () => {
    const { segments } = normalize(
      parse({
        segments: [
          { start: 1, end: 2, text: 'Real' },
          { start: 99, end: 100, text: 'Invented' },
        ],
      }),
      10_000,
    );

    expect(segments.map((s) => s.text)).toEqual(['Real']);
  });

  /** A click on a transcript line has to seek somewhere that exists. */
  it('never leaves end before start', () => {
    const { segments } = normalize(parse({ segments: [{ start: 5, end: 1, text: 'Hi' }] }), 10_000);

    expect(segments[0].end).toBeGreaterThanOrEqual(segments[0].start);
  });

  it('orders segments and chapters by time', () => {
    const { segments, chapters } = normalize(
      parse({
        segments: [
          { start: 5, end: 6, text: 'Second' },
          { start: 1, end: 2, text: 'First' },
        ],
        chapters: [
          { start: 5, title: 'Later' },
          { start: 0, title: 'Earlier' },
        ],
      }),
      10_000,
    );

    expect(segments.map((s) => s.text)).toEqual(['First', 'Second']);
    expect(chapters.map((c) => c.title)).toEqual(['Earlier', 'Later']);
  });

  /** Two markers on the same frame render on top of each other. */
  it('drops a duplicate chapter start', () => {
    const { chapters } = normalize(
      parse({
        chapters: [
          { start: 3, title: 'One' },
          { start: 3, title: 'Two' },
        ],
      }),
      10_000,
    );

    expect(chapters).toEqual([{ start: 3, title: 'One' }]);
  });

  /**
   * The flat column is built from the segments rather than taken from the
   * model, so a search hit always has a timestamp to jump to.
   */
  it('builds the flat text out of the segments it kept', () => {
    const { text } = normalize(
      parse({
        segments: [
          { start: 1, end: 2, text: 'Kept' },
          { start: 99, end: 100, text: 'Dropped' },
        ],
      }),
      10_000,
    );

    expect(text).toBe('Kept');
  });

  it('truncates the flat text at §13.4’s byte cap, on a word boundary', () => {
    const long = Array.from({ length: 40_000 }, () => 'word').join(' ');
    const { text } = normalize(parse({ segments: [{ start: 0, end: 1, text: long }] }), 10_000);

    expect(Buffer.byteLength(text, 'utf8')).toBeLessThanOrEqual(MAX_TRANSCRIPT_TEXT_BYTES);
    expect(text.endsWith('word')).toBe(true);
  });

  it('keeps a speaker label when the model supplies one', () => {
    const { segments } = normalize(
      parse({ segments: [{ start: 0, end: 1, text: 'Hi', speaker: 'Maya' }] }),
      10_000,
    );

    expect(segments[0]).toEqual({ start: 0, end: 1, text: 'Hi', speaker: 'Maya' });
  });
});
