import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Env } from '../config/env.schema';
import { AUDIO_MIME_TYPES, TRANSCRIPT_STALE_MS } from '../transcripts/transcripts.constants';
import { GatewayTranscriptionProvider } from './gateway-transcription.provider';

const KEY = 'sk-cp-test-key-0123456789';
const REQUEST = { audio: Buffer.from('opus'), mimeType: 'audio/ogg', durationMs: 10_000 };

const AUDIO_JSON = {
  language: 'en',
  segments: [
    { start: 0, end: 4, text: 'Hello there.' },
    { start: 4, end: 9, text: 'This is the demo.' },
  ],
  chapters: [{ start: 0, title: 'Intro' }],
  summary: 'A summary.',
  title: 'A title',
};

/** Speech-to-text replies carry more per segment than is used. */
const STT_JSON = {
  language: 'en',
  text: 'Hello there. This is the demo.',
  segments: [
    { id: 0, start: 0, end: 4.2, text: ' Hello there.', tokens: [1] },
    { id: 1, start: 4.2, end: 9.1, text: ' This is the demo.', tokens: [2] },
  ],
};

const METADATA_JSON = {
  chapters: [
    { segment: 0, title: 'Greeting' },
    { segment: 1, title: 'Demo' },
  ],
  summary: 'A backup summary.',
  title: 'A backup title',
};

function config(over: Partial<Env> = {}): ConfigService<Env, true> {
  const values: Record<string, unknown> = {
    AI_GATEWAY_URL: 'https://gateway.example.com',
    AI_GATEWAY_API_KEY: KEY,
    GENAI_TIMEOUT_MS: 120_000,
    ...over,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService<Env, true>;
}

const provider = (over: Partial<Env> = {}) => new GatewayTranscriptionProvider(config(over));

/** An SSE body, delivered in small pieces so that frames straddle reads. */
function sseResponse(body: string): Response {
  const bytes = new TextEncoder().encode(body);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 7) controller.enqueue(bytes.slice(at, at + 7));
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
}

const frame = (delta: string, extra: Record<string, unknown> = {}) =>
  `data: ${JSON.stringify({
    model: 'vendor/test-model',
    choices: [{ delta: { content: delta }, finish_reason: null }],
    ...extra,
  })}\n\n`;

const stop = (reason = 'stop') =>
  `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\ndata: [DONE]\n\n`;

/** A complete streamed answer whose content is split across two frames. */
function answer(content: unknown, model = 'vendor/test-model'): Response {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  const half = Math.ceil(text.length / 2);
  return sseResponse(
    `: keepalive\n\n${frame(text.slice(0, half), { model })}${frame(text.slice(half), { model })}${stop()}`,
  );
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

const failure = (status: number, code: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: { message: 'SECRET-BODY', code } }), { status, headers });

const timeout = () => new DOMException('timed out', 'TimeoutError');

describe('GatewayTranscriptionProvider', () => {
  let fetchMock: Mock<(url: string, init: RequestInit) => Promise<Response>>;
  let warnings: string[];

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    warnings = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((message: unknown) => {
      warnings.push(String(message));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const reply = (...responses: (Response | Error)[]) => {
    for (const next of responses) {
      if (next instanceof Response) fetchMock.mockResolvedValueOnce(next);
      else fetchMock.mockRejectedValueOnce(next);
    }
  };
  const call = (index: number) => fetchMock.mock.calls[index];
  const chatBody = (index: number) => JSON.parse(call(index)[1].body as string);
  const paths = () => fetchMock.mock.calls.map(([url]) => new URL(url).pathname);
  const backupSucceeds = () => [json(STT_JSON), answer(METADATA_JSON)];

  it('refuses to be built without both settings', () => {
    expect(() => provider({ AI_GATEWAY_URL: undefined })).toThrow(/URL and its key/);
    expect(() => provider({ AI_GATEWAY_API_KEY: '  ' })).toThrow(/URL and its key/);
  });

  describe('main route', () => {
    it('sends one streamed pulsar request and returns the whole result', async () => {
      reply(answer(AUDIO_JSON, 'vendor/audio-model'));

      const result = await provider().transcribe(REQUEST);

      expect(result).toEqual({
        language: 'en',
        segments: AUDIO_JSON.segments,
        chapters: AUDIO_JSON.chapters,
        summary: 'A summary.',
        title: 'A title',
        model: 'vendor/audio-model',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = call(0);
      expect(url).toBe('https://gateway.example.com/v1/chat/completions');
      expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
      expect(init.redirect).toBe('error');

      const body = chatBody(0);
      expect(body).toMatchObject({ model: 'pulsar', stream: true });
      expect(body).not.toHaveProperty('reasoning_effort');
      expect(body.response_format.type).toBe('json_schema');
      expect(body.messages[1].content[0].text).toContain('10 seconds');
      expect(body.messages[1].content[1]).toEqual({
        type: 'input_audio',
        input_audio: { data: REQUEST.audio.toString('base64'), format: 'ogg' },
      });
    });

    it.each(['https://gateway.example.com/', 'https://gateway.example.com/v1/'])(
      'accepts %s as the gateway address',
      async (url) => {
        reply(answer(AUDIO_JSON));
        await provider({ AI_GATEWAY_URL: url }).transcribe(REQUEST);
        expect(call(0)[0]).toBe('https://gateway.example.com/v1/chat/completions');
      },
    );

    it('stores the model the gateway reports, cut to the column width', async () => {
      reply(answer(AUDIO_JSON, `vendor/${'m'.repeat(100)}`));
      const result = await provider().transcribe(REQUEST);
      expect(result.model).toHaveLength(60);
      expect(result.model.startsWith('vendor/mmm')).toBe(true);
    });

    it('clamps timestamps to the recording', async () => {
      reply(
        answer({
          ...AUDIO_JSON,
          segments: [
            { start: 9, end: 99, text: 'Late' },
            { start: 50, end: 60, text: 'Gone' },
          ],
          chapters: [{ start: 500, title: 'Nowhere' }],
        }),
      );

      const result = await provider().transcribe(REQUEST);

      expect(result.segments).toEqual([{ start: 9, end: 10, text: 'Late' }]);
      expect(result.chapters).toEqual([]);
    });

    it('accepts silence as an answer rather than a reason to ask again', async () => {
      reply(answer({ language: null, segments: [], chapters: [], summary: null, title: null }));
      const result = await provider().transcribe(REQUEST);
      expect(result.segments).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('reads JSON wrapped in a Markdown fence', async () => {
      reply(answer(`\`\`\`json\n${JSON.stringify(AUDIO_JSON)}\n\`\`\``));
      const result = await provider().transcribe(REQUEST);
      expect(result.segments).toHaveLength(2);
    });

    it('drops a language too long for the column instead of failing the insert', async () => {
      reply(answer({ ...AUDIO_JSON, language: 'haitian creole' }));
      expect((await provider().transcribe(REQUEST)).language).toBeNull();
    });
  });

  describe('every accepted audio type', () => {
    const NAMES: Record<string, [format: string, mimeType: string]> = {
      'audio/ogg': ['ogg', 'audio/ogg'],
      'audio/opus': ['ogg', 'audio/ogg'],
      'audio/webm': ['webm', 'audio/webm'],
      'audio/mpeg': ['mp3', 'audio/mpeg'],
      'audio/mp4': ['m4a', 'audio/mp4'],
      'audio/aac': ['aac', 'audio/aac'],
      'audio/wav': ['wav', 'audio/wav'],
      'audio/flac': ['flac', 'audio/flac'],
    };

    it.each(AUDIO_MIME_TYPES)('names %s for both routes', async (mimeType) => {
      const [format, fileType] = NAMES[mimeType];
      reply(failure(503, 'upstream_failed'), ...backupSucceeds());

      await provider().transcribe({ ...REQUEST, mimeType });

      expect(chatBody(0).messages[1].content[1].input_audio.format).toBe(format);
      const file = (call(1)[1].body as FormData).get('file') as File;
      expect(file.name).toBe(`audio.${format}`);
      expect(file.type).toBe(fileType);
    });
  });

  describe('backup route', () => {
    it('transcribes with pulsar and summarises with pulsar-smart', async () => {
      reply(failure(503, 'upstream_failed'), ...backupSucceeds());

      const result = await provider().transcribe(REQUEST);

      expect(paths()).toEqual([
        '/v1/chat/completions',
        '/v1/audio/transcriptions',
        '/v1/chat/completions',
      ]);
      const form = call(1)[1].body as FormData;
      expect(form.get('model')).toBe('pulsar');
      expect(form.get('response_format')).toBe('verbose_json');
      expect(chatBody(2)).toMatchObject({ model: 'pulsar-smart', stream: true });
      expect(chatBody(2)).not.toHaveProperty('reasoning_effort');
      expect(chatBody(2).messages[1].content).toContain('[1] (at 4s) This is the demo.');

      expect(result).toEqual({
        language: 'en',
        segments: [
          { start: 0, end: 4.2, text: 'Hello there.' },
          { start: 4.2, end: 9.1, text: 'This is the demo.' },
        ],
        // Chapter times are the segments' own, never the text model's.
        chapters: [
          { start: 0, title: 'Greeting' },
          { start: 4.2, title: 'Demo' },
        ],
        summary: 'A backup summary.',
        title: 'A backup title',
        model: 'pulsar+vendor/test-model',
      });
    });

    it.each([
      ['lane:stt', 'vendor/text', 'lane:stt+vendor/text'],
      ['lane:stt', 't'.repeat(80), `lane:stt+${'t'.repeat(51)}`],
      ['s'.repeat(80), 'vendor/text', `${'s'.repeat(48)}+vendor/text`],
      ['s'.repeat(80), 't'.repeat(80), `${'s'.repeat(29)}+${'t'.repeat(30)}`],
    ])('stores both models within the column width (%s, %s)', async (stt, text, stored) => {
      reply(
        failure(503, 'upstream_failed'),
        json({ ...STT_JSON, model: stt }),
        answer(METADATA_JSON, text),
      );
      expect((await provider().transcribe(REQUEST)).model).toBe(stored);
    });

    it.each([
      ['a 500', failure(500, 'server_error')],
      ['a gateway restart with no JSON', new Response('<html>', { status: 502 })],
      ['no capable model', failure(422, 'no_capable_model')],
      ['no model suiting Pulsar', failure(503, 'no_capable_model')],
      ['every model rejecting it', failure(400, 'provider_rejected_request')],
      ['a rate limit on every model', failure(429, 'rate_limit_exceeded')],
      ['every model being exhausted', failure(429, 'routing_exhausted')],
      ['every model being out of quota', failure(429, 'quota_exceeded')],
      ['a network failure', new TypeError('fetch failed')],
      ['a timeout', timeout()],
      ['invalid JSON', answer('I cannot do that')],
      ['JSON that is not a transcript', answer({ mood: 'chipper' })],
      ['an empty answer', sseResponse(stop())],
      ['a cut-off answer', sseResponse(frame('{"segments":[') + stop('length'))],
      ['a stream that just ends', sseResponse(frame(JSON.stringify(AUDIO_JSON)))],
      ['a broken frame', sseResponse('data: {nope\n\n')],
      [
        'every segment outside the recording',
        answer({ ...AUDIO_JSON, segments: [{ start: 99, end: 100, text: 'x' }] }),
      ],
      [
        'a mid-stream error',
        sseResponse(
          frame('{"language"') +
            'data: {"error":{"type":"stream_error","message":"SECRET-BODY"}}\n\ndata: [DONE]\n\n',
        ),
      ],
      [
        'an exhaustion error sent after keep-alives',
        sseResponse(
          ': keepalive\n\ndata: {"error":{"type":"rate_limit_error","code":"rate_limit_exceeded"}}\n\n',
        ),
      ],
    ] as [string, Response | Error][])('runs after %s', async (_name, first) => {
      reply(first, ...backupSucceeds());

      const result = await provider().transcribe(REQUEST);

      expect(result.summary).toBe('A backup summary.');
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it.each([
      ['a bad key', failure(401, 'invalid_api_key'), 'provider_error'],
      ['a model the key may not use', failure(403, 'model_not_allowed'), 'provider_error'],
      ['a model that does not exist', failure(404, 'model_not_found'), 'provider_error'],
      ['a bad request', failure(400, 'invalid_body'), 'provider_error'],
      ['audio that is too large', failure(413, 'body_too_large'), 'too_large'],
      ['a plain-text 413', new Response('too big', { status: 413 }), 'too_large'],
      ['the key’s per-minute limit', failure(429, 'app_rate_limited'), 'provider_error'],
      ['the key’s daily limit', failure(429, 'app_daily_limit'), 'provider_error'],
      ['the key’s concurrency limit', failure(429, 'app_concurrency_limit'), 'provider_error'],
      ['the address’s limit', failure(429, 'ip_rate_limited'), 'provider_error'],
      ['a 429 of unknown scope', new Response('slow down', { status: 429 }), 'provider_error'],
      [
        'a too-large error mid-stream',
        sseResponse('data: {"error":{"code":"context_length_exceeded"}}\n\n'),
        'too_large',
      ],
    ] as [string, Response, string][])('is not tried after %s', async (_name, first, code) => {
      reply(first);

      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({ code });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('when both routes fail', () => {
    it('stops at speech-to-text', async () => {
      reply(failure(503, 'upstream_failed'), failure(503, 'upstream_failed'));
      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({
        code: 'provider_error',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not add requests after the key’s limit on the backup route', async () => {
      reply(failure(503, 'upstream_failed'), failure(429, 'app_daily_limit'));
      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({
        code: 'provider_error',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['the text model failing', failure(503, 'upstream_failed'), 'provider_error'],
      ['the text model timing out', timeout(), 'timed_out'],
      ['invalid JSON from it', answer('nope'), 'unusable_output'],
      ['extra keys from it', answer({ ...METADATA_JSON, mood: 'x' }), 'unusable_output'],
      [
        'a chapter at a segment that does not exist',
        answer({ ...METADATA_JSON, chapters: [{ segment: 7, title: 'x' }] }),
        'unusable_output',
      ],
      [
        'a mid-stream error from it',
        sseResponse(frame('{') + 'data: {"error":{"type":"stream_error"}}\n\n'),
        'provider_error',
      ],
    ] as [string, Response | Error, string][])('reports %s', async (_name, last, code) => {
      reply(failure(503, 'upstream_failed'), json(STT_JSON), last);

      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({ code });
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
  });

  describe('missing timestamps', () => {
    it.each([
      ['no segments at all', { text: 'Hello there.' }],
      ['an empty segment list', { text: '', segments: [] }],
      ['segments without times', { segments: [{ text: 'Hello there.' }] }],
      ['one line without a time', { segments: [STT_JSON.segments[0], { text: 'More.' }] }],
      ['times outside the recording', { segments: [{ start: 40, end: 41, text: 'Hi' }] }],
      ['only blank lines', { segments: [{ start: 0, end: 1, text: '  ' }] }],
    ])('fails on %s and never asks the text model', async (_name, heard) => {
      reply(failure(503, 'upstream_failed'), json(heard));

      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({
        code: 'unusable_output',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('deadlines', () => {
    it('gives each step its own limit', async () => {
      const limits = vi.spyOn(AbortSignal, 'timeout');
      vi.useFakeTimers({ toFake: ['Date'] });
      reply(failure(503, 'upstream_failed'), ...backupSucceeds());

      await provider().transcribe(REQUEST);

      expect(limits.mock.calls.map(([ms]) => ms)).toEqual([65_000, 40_000, 45_000]);
    });

    it('cuts a later step to what is left of the whole', async () => {
      const limits = vi.spyOn(AbortSignal, 'timeout');
      vi.useFakeTimers({ toFake: ['Date'] });
      const after = (ms: number, response: Response | Error) => () => {
        vi.setSystemTime(Date.now() + ms);
        return response instanceof Response ? Promise.resolve(response) : Promise.reject(response);
      };
      fetchMock
        .mockImplementationOnce(after(65_000, timeout()))
        .mockImplementationOnce(after(40_000, json(STT_JSON)))
        .mockImplementationOnce(after(1_000, answer(METADATA_JSON)));

      await provider().transcribe(REQUEST);

      expect(limits.mock.calls.map(([ms]) => ms)).toEqual([65_000, 40_000, 15_000]);
    });

    it('sends nothing more once the overall deadline has passed', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      fetchMock.mockImplementationOnce(() => {
        vi.setSystemTime(Date.now() + 120_000);
        return Promise.reject(timeout());
      });

      await expect(provider().transcribe(REQUEST)).rejects.toMatchObject({ code: 'timed_out' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('cuts off requests and streams that never finish', async () => {
      // Behaves like fetch: the signal rejects the request, or errors the body mid-read.
      const stalled = (init: RequestInit) =>
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(frame('{')));
            init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
          },
        });
      fetchMock
        .mockImplementationOnce((_url, init) => Promise.resolve(new Response(stalled(init))))
        .mockImplementationOnce(
          (_url, init) =>
            new Promise((_resolve, reject) => {
              init.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
            }),
        );
      // AbortSignal timers do not keep the event loop alive on their own.
      const alive = setInterval(() => {}, 10);

      await expect(provider({ GENAI_TIMEOUT_MS: 200 }).transcribe(REQUEST)).rejects.toMatchObject({
        code: 'timed_out',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      clearInterval(alive);
    });

    it('can never outlast the stale-job window, however high the ceiling is set', async () => {
      const limits = vi.spyOn(AbortSignal, 'timeout');
      reply(failure(503, 'upstream_failed'), ...backupSucceeds());

      await provider({ GENAI_TIMEOUT_MS: 3_600_000 }).transcribe(REQUEST);

      const total = limits.mock.calls.reduce((sum, [ms]) => sum + ms, 0);
      expect(total).toBeLessThan(TRANSCRIPT_STALE_MS);
    });
  });

  it('names the step that failed, since two of them ask for the same model', async () => {
    reply(failure(503, 'upstream_failed'), failure(502, 'provider_degraded'));
    await expect(provider().transcribe(REQUEST)).rejects.toThrow(
      'Speech-to-text step failed with status 502 (provider_degraded).',
    );
    expect(warnings).toEqual([
      'Audio step failed with status 503 (upstream_failed). Trying speech-to-text instead.',
    ]);

    reply(failure(503, 'upstream_failed'), json(STT_JSON), failure(503, 'no_capable_model'));
    await expect(provider().transcribe(REQUEST)).rejects.toThrow(
      'Text step failed with status 503 (no_capable_model).',
    );
  });

  it('keeps the key, response bodies and speech out of errors and logs', async () => {
    reply(
      failure(503, 'upstream_failed', { 'x-request-id': 'req-123' }),
      json(STT_JSON),
      answer('Hello there, SECRET-BODY'),
    );

    const error = (await provider()
      .transcribe(REQUEST)
      .catch((e: unknown) => e)) as Error;

    const everything = [error.message, ...warnings].join('\n');
    expect(everything).toContain('request req-123');
    expect(everything).not.toContain(KEY);
    expect(everything).not.toContain('SECRET-BODY');
    expect(everything).not.toContain('Hello there');
    expect(everything).not.toContain(REQUEST.audio.toString('base64'));
  });
});
