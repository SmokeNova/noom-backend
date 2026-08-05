import { z } from 'zod';
import type { Chapter, TranscriptSegment } from '../db/schema';

/**
 * §13.4's trust boundary, pointed at the model instead of the browser.
 *
 * The plan wrote these caps for a transcript **posted by the client**, because
 * Puter.js ran the model in the user's tab. Generation moved server-side when
 * the provider changed, which removes the forgery problem entirely — nobody can
 * POST a transcript any more, they can only POST audio — and leaves the other
 * half exactly as it was: a language model's output is *generated* text, not
 * *validated* text, and a 40 MB response or a chapter starting at hour nine is
 * a thing it can produce without anything having gone wrong at the network
 * level.
 *
 * So the same limits survive, with one change of emphasis. Nothing here
 * coerces: a malformed segment fails the parse and the run is recorded as
 * `unusable_output`, rather than being repaired into something plausible that
 * nobody can trace back to what the model actually said.
 */

/** §13.4: cap `text` at 200 KB and `segments` at 5000 entries. */
export const MAX_TRANSCRIPT_TEXT_BYTES = 200 * 1024;
export const MAX_SEGMENTS = 5000;
/** Not in §13.4 — §12.3 asks for 3–6 chapters, so twenty is already generous. */
export const MAX_CHAPTERS = 20;
export const MAX_SUMMARY_LENGTH = 2000;
/** Matches `videos.ai_title_suggested`'s column width. */
export const MAX_TITLE_LENGTH = 200;

const segment = z
  .object({
    start: z.number().finite().min(0),
    end: z.number().finite().min(0),
    text: z.string().min(1),
    speaker: z.string().max(80).optional(),
  })
  .strict();

const chapter = z
  .object({
    start: z.number().finite().min(0),
    title: z.string().min(1).max(120),
  })
  .strict();

export const transcriptionResponseSchema = z
  .object({
    language: z.string().max(20).nullish(),
    segments: z.array(segment).max(MAX_SEGMENTS),
    chapters: z.array(chapter).max(MAX_CHAPTERS).default([]),
    summary: z.string().max(MAX_SUMMARY_LENGTH).nullish(),
    title: z.string().max(MAX_TITLE_LENGTH).nullish(),
  })
  .strict();

export type TranscriptionResponse = z.infer<typeof transcriptionResponseSchema>;

/**
 * Drops what falls outside the recording and rebuilds the flat text.
 *
 * Clamping rather than rejecting, and the asymmetry with the parse above is
 * deliberate. A *malformed* segment means the response is not the shape we
 * asked for and nothing about it can be trusted; a segment ending at 310 s in a
 * 300 s recording means the model rounded, which is ordinary — and throwing the
 * whole transcript away over half a second would fail the common case to punish
 * the rare one.
 *
 * §13.4's rule is "verify `start`/`end` fall within `0..durationMs`", and that
 * is what this enforces. A segment starting past the end is dropped outright:
 * it cannot be about anything in the video. `end` is pulled back to the
 * recording's length, and to `start` if the model emitted them backwards, so a
 * click on a transcript line always seeks somewhere that exists.
 */
export function normalize(
  response: TranscriptionResponse,
  durationMs: number,
): {
  segments: TranscriptSegment[];
  chapters: Chapter[];
  text: string;
} {
  const durationSec = Math.max(0, durationMs / 1000);

  const segments: TranscriptSegment[] = [];
  for (const raw of response.segments) {
    if (raw.start > durationSec) continue;
    const start = clamp(raw.start, 0, durationSec);
    const end = clamp(Math.max(raw.end, start), start, durationSec);
    const text = raw.text.trim();
    if (!text) continue;
    segments.push(raw.speaker ? { start, end, text, speaker: raw.speaker } : { start, end, text });
  }

  segments.sort((a, b) => a.start - b.start);

  const chapters: Chapter[] = [];
  const seen = new Set<number>();
  for (const raw of response.chapters) {
    if (raw.start > durationSec) continue;
    const start = clamp(raw.start, 0, durationSec);
    // Two chapters at the same second render as two markers on top of each
    // other and two rows that seek to the same frame.
    if (seen.has(start)) continue;
    seen.add(start);
    chapters.push({ start, title: raw.title.trim() });
  }
  chapters.sort((a, b) => a.start - b.start);

  return { segments, chapters, text: flatten(segments) };
}

/**
 * The flat `text` column (§5.8) — what full-text search reads and what a "copy
 * transcript" button hands over. Built here rather than taken from the model so
 * it can never disagree with `segments`: they are the same words by
 * construction, and a search hit therefore always has a timestamp to jump to.
 *
 * Truncated on a whitespace boundary at §13.4's 200 KB, measured in **bytes**
 * rather than characters because that is what the column and the `tsvector`
 * cost are counted in.
 */
function flatten(segments: TranscriptSegment[]): string {
  const joined = segments.map((s) => s.text).join(' ');
  if (Buffer.byteLength(joined, 'utf8') <= MAX_TRANSCRIPT_TEXT_BYTES) return joined;

  const cut = Buffer.from(joined, 'utf8')
    .subarray(0, MAX_TRANSCRIPT_TEXT_BYTES)
    .toString('utf8')
    // The byte cut can land mid-codepoint; `toString` leaves a replacement
    // character there, and the last word is a fragment either way.
    .replace(/�$/, '');

  const lastSpace = cut.lastIndexOf(' ');
  return lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
