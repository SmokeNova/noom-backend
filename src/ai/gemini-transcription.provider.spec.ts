import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.schema';
import { TranscriptionError } from './ai.port';
import { GeminiTranscriptionProvider } from './gemini-transcription.provider';

const REQUEST = { audio: Buffer.from('opus'), mimeType: 'audio/ogg', durationMs: 10_000 };

const MODEL_JSON = {
  language: 'en',
  segments: [{ start: 0, end: 2, text: 'Hello there' }],
  chapters: [{ start: 0, title: 'Intro' }],
  summary: 'A summary.',
  title: 'A title',
};

function config(over: Partial<Env> = {}): ConfigService<Env, true> {
  const values: Record<string, unknown> = {
    GENAI_API_KEY: 'test-key-0123456789012345',
    GENAI_MODEL: 'gemini-3.6-flash',
    GENAI_TIMEOUT_MS: 120_000,
    ...over,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService<Env, true>;
}

/** A `generateContent` reply, with the model's text where the real one puts it. */
const reply = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('GeminiTranscriptionProvider', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(() => Promise.resolve(reply(JSON.stringify(MODEL_JSON))));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('enabled', () => {
    it('is false with no key, so the feature can be switched off by configuration', () => {
      expect(new GeminiTranscriptionProvider(config({ GENAI_API_KEY: undefined })).enabled).toBe(
        false,
      );
    });

    it('is true once a key is present', () => {
      expect(new GeminiTranscriptionProvider(config()).enabled).toBe(true);
    });
  });

  describe('the request', () => {
    it('sends the audio inline alongside the instruction, in one call', async () => {
      await new GeminiTranscriptionProvider(config()).transcribe(REQUEST);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

      expect(url).toContain('/models/gemini-3.6-flash:generateContent');
      const body = JSON.parse(init.body as string);
      const parts = body.contents[0].parts;
      expect(parts[1].inlineData).toEqual({
        mimeType: 'audio/ogg',
        data: REQUEST.audio.toString('base64'),
      });
      expect(parts[0].text).toContain('10 seconds');
    });

    /**
     * A header rather than `?key=`, so the credential never lands in a proxy's
     * access log or in an error message that quotes the URL.
     */
    it('carries the key in a header and never in the URL', async () => {
      await new GeminiTranscriptionProvider(config()).transcribe(REQUEST);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

      expect(url).not.toContain('test-key');
      expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
        'test-key-0123456789012345',
      );
    });

    /**
     * `responseSchema` constrains the decoder rather than asking the model
     * nicely — the difference between parsing a reply and parsing a reply
     * usually.
     */
    it('constrains the reply to the JSON shape it expects', async () => {
      await new GeminiTranscriptionProvider(config()).transcribe(REQUEST);
      const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);

      expect(body.generationConfig.responseMimeType).toBe('application/json');
      expect(body.generationConfig.responseSchema.required).toContain('segments');
    });
  });

  describe('the reply', () => {
    it('returns validated, duration-clamped segments and chapters', async () => {
      const result = await new GeminiTranscriptionProvider(config()).transcribe(REQUEST);

      expect(result).toMatchObject({
        language: 'en',
        summary: 'A summary.',
        title: 'A title',
        model: 'gemini-3.6-flash',
      });
      expect(result.segments).toEqual([{ start: 0, end: 2, text: 'Hello there' }]);
    });

    it('clamps a timestamp past the end of the recording', async () => {
      fetchMock.mockResolvedValueOnce(
        reply(JSON.stringify({ ...MODEL_JSON, segments: [{ start: 9, end: 99, text: 'Hi' }] })),
      );

      const result = await new GeminiTranscriptionProvider(config()).transcribe(REQUEST);

      expect(result.segments).toEqual([{ start: 9, end: 10, text: 'Hi' }]);
    });

    it('reports non-JSON as unusable rather than crashing', async () => {
      fetchMock.mockResolvedValueOnce(reply('I am afraid I cannot do that'));

      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'unusable_output' });
    });

    it('reports JSON that is not a transcript as unusable', async () => {
      fetchMock.mockResolvedValueOnce(reply(JSON.stringify({ mood: 'chipper' })));

      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'unusable_output' });
    });

    it('reports an empty candidate list as unusable', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
      );

      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'unusable_output' });
    });
  });

  describe('failures', () => {
    it('refuses before the network when no key is configured', async () => {
      await expect(
        new GeminiTranscriptionProvider(config({ GENAI_API_KEY: undefined })).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'ai_disabled' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    /**
     * A timeout is worth retrying in a minute; a 429 from the free tier is worth
     * retrying tomorrow. Storing them as one code would lose that.
     */
    it('separates a timeout from an HTTP failure', async () => {
      fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'timed_out' });

      fetchMock.mockResolvedValueOnce(new Response('rate limited', { status: 429 }));
      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'provider_error' });
    });

    it('maps a 413 to too_large, which is the one failure the caller caused', async () => {
      fetchMock.mockResolvedValueOnce(new Response('too big', { status: 413 }));

      await expect(
        new GeminiTranscriptionProvider(config()).transcribe(REQUEST),
      ).rejects.toMatchObject({ code: 'too_large' });
    });

    /** The provider's own error text quotes the request; it must not reach a user. */
    it('never surfaces the provider’s error body', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response('API key AIzaSyEXAMPLE is invalid', { status: 400 }),
      );

      const error = await new GeminiTranscriptionProvider(config())
        .transcribe(REQUEST)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(TranscriptionError);
      expect((error as Error).message).not.toContain('AIzaSy');
    });
  });
});
