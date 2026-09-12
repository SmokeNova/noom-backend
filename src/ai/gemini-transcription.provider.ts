import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import {
  TranscriptionError,
  type TranscriptionProvider,
  type TranscriptionRequest,
  type TranscriptionResult,
} from './ai.port';
import { normalize, transcriptionResponseSchema } from './transcript.schema';

/**
 * Google's Generative Language REST API, over `fetch`.
 *
 * **No SDK, on purpose.** `@google/genai` would add a dependency tree to a
 * project that installs eleven runtime packages, to build one POST body and read
 * one field out of the reply. The REST surface used here is four keys deep and
 * versioned in the URL; the client is the forty lines below, and swapping
 * provider means writing another forty rather than reconciling two SDKs' idea of
 * a retry policy.
 *
 * ── Why one call and not two ────────────────────────────────────────────────
 *
 * `IMPLEMENTATION_PLAN.md` §12.2 describes a pipeline: speech-to-text, then a
 * second chat call that reads the transcript back and produces the title,
 * summary and chapters. That shape came from Puter.js exposing two separate
 * endpoints. A multimodal model does not need it — the audio and the instruction
 * go in the same request, and the structured reply carries the transcript *and*
 * the metadata. It halves the request count against a free tier measured in
 * requests per day, removes a failure mode where the transcript lands and the
 * chapters do not, and lets the model hear tone and pauses when it picks the
 * chapter boundaries rather than inferring them from its own text.
 *
 * ── Why the audio is inline ─────────────────────────────────────────────────
 *
 * The Files API exists for large inputs and would be the right answer for a
 * podcast. A recording here is capped at five minutes and arrives as mono Opus
 * at 32 kbps — about 1.2 MB — which is comfortably inside the request-size limit
 * for inline data, so uploading it as a separate resource would add a round trip,
 * a second failure mode, and an object with a lifetime to manage.
 */
@Injectable()
export class GeminiTranscriptionProvider implements TranscriptionProvider {
  private readonly logger = new Logger(GeminiTranscriptionProvider.name);
  private readonly apiKey: string | undefined;
  readonly model: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService<Env, true>) {
    this.apiKey = config.get('GENAI_API_KEY', { infer: true });
    this.model = config.get('GENAI_MODEL', { infer: true });
    this.timeoutMs = config.get('GENAI_TIMEOUT_MS', { infer: true });

    if (!this.apiKey) {
      this.logger.warn('GENAI_API_KEY is not set — transcripts and chapters are disabled');
    }
  }

  get enabled(): boolean {
    return this.apiKey !== undefined;
  }

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
    if (!this.apiKey) {
      throw new TranscriptionError('ai_disabled', 'No AI provider is configured.');
    }

    const body = {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [
        {
          parts: [
            { text: `Recording length: ${Math.round(request.durationMs / 1000)} seconds.` },
            {
              inlineData: {
                mimeType: request.mimeType,
                data: request.audio.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        /**
         * Transcription is recall, not reasoning. The default thinking budget
         * spends tokens deliberating over something the model already heard,
         * which on a free tier is quota bought for nothing — and the chapter
         * headings do not measurably improve for it.
         */
        thinkingConfig: { thinkingLevel: 'low' },
      },
    };

    const response = await this.post(body);
    const text = extractText(response);

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new TranscriptionError('unusable_output', 'The model did not return JSON.');
    }

    const validated = transcriptionResponseSchema.safeParse(parsed);
    if (!validated.success) {
      this.logger.warn(`Rejected model output: ${validated.error.issues[0]?.message ?? 'invalid'}`);
      throw new TranscriptionError(
        'unusable_output',
        'The model returned something that is not a transcript.',
      );
    }

    const { segments, chapters } = normalize(validated.data, request.durationMs);

    return {
      language: validated.data.language ?? null,
      segments,
      chapters,
      summary: validated.data.summary?.trim() || null,
      title: validated.data.title?.trim() || null,
      model: this.model,
    };
  }

  /**
   * The transport, and the two failures worth separating.
   *
   * A timeout and an HTTP error are stored as different codes because they mean
   * different things to whoever retries: `timed_out` is worth trying again in a
   * minute, a 429 from the free tier is worth trying again tomorrow. The
   * provider's own error body is logged and never surfaced — it quotes the
   * request, and the request contains the audio's metadata.
   */
  private async post(body: unknown): Promise<unknown> {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/` +
      `${encodeURIComponent(this.model)}:generateContent`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // A header rather than `?key=`, so the credential never lands in a
          // proxy's access log or in an error message quoting the URL.
          'x-goog-api-key': this.apiKey as string,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
      throw new TranscriptionError(
        timedOut ? 'timed_out' : 'provider_error',
        timedOut ? 'The model did not answer in time.' : 'The model could not be reached.',
      );
    }

    if (!response.ok) {
      // Provider bodies can quote request data or credentials. The status is
      // enough to distinguish capacity, configuration, and upstream outages;
      // the body never belongs in application logs or telemetry.
      this.logger.error(`Gemini request failed with status ${response.status}`);
      /**
       * 413 is the one status that is the caller's fault rather than ours: the
       * audio was bigger than the endpoint accepts. Everything else — 429 over
       * the free tier's daily limit, a 5xx, a 400 about the model name — is a
       * server-side configuration or capacity problem, and telling the user to
       * re-record would be wrong.
       */
      throw new TranscriptionError(
        response.status === 413 ? 'too_large' : 'provider_error',
        `The model request failed with status ${response.status}.`,
      );
    }

    return response.json();
  }
}

/**
 * The reply's shape, declared to the API rather than asked for in prose.
 *
 * `responseSchema` makes the model's decoder emit conforming JSON instead of
 * making JSON a request it can decline — which is the difference between
 * parsing a reply and parsing a reply *usually*. `transcript.schema.ts` still
 * validates what arrives: this constrains the generation, it is not a promise
 * about the bytes.
 */
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          text: { type: 'string' },
        },
        required: ['start', 'end', 'text'],
        propertyOrdering: ['start', 'end', 'text'],
      },
    },
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: { start: { type: 'number' }, title: { type: 'string' } },
        required: ['start', 'title'],
        propertyOrdering: ['start', 'title'],
      },
    },
    summary: { type: 'string' },
    title: { type: 'string' },
  },
  required: ['language', 'segments', 'chapters', 'summary', 'title'],
  propertyOrdering: ['language', 'segments', 'chapters', 'summary', 'title'],
} as const;

/**
 * §12.3's prompt, rewritten for audio input.
 *
 * The last sentence is the one that earns its place. A model asked to summarise
 * thirty seconds of silence will write a plausible summary of a screen
 * recording, because that is what the request implies exists — and a
 * confabulated transcript is worse than no transcript, since it is indexed,
 * searchable and indistinguishable from a real one after the fact.
 */
const SYSTEM_INSTRUCTION = [
  'You transcribe screen recordings and summarise them.',
  'Transcribe the spoken audio verbatim into segments of one or two sentences,',
  'each with start and end times in seconds measured from the beginning of the recording.',
  'Then produce 3 to 6 chapters covering the whole recording, a summary of two or three',
  'sentences, and a suggested title of at most 60 characters.',
  'Use the language that is spoken; do not translate.',
  'If there is no intelligible speech, return empty segments and chapters, a null summary',
  'and a null title. Never invent content that is not spoken.',
].join(' ');

/** The model's text lives four keys deep, and any of them can be absent. */
function extractText(response: unknown): string {
  const parts = (response as GeminiResponse | undefined)?.candidates?.[0]?.content?.parts;
  const text = parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new TranscriptionError('unusable_output', 'The model returned an empty response.');
  }
  return text;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}
