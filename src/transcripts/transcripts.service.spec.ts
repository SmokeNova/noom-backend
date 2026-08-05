import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import { TEST_USER, TEST_VIDEO_ID, videoRow } from '../../test/fixtures';
import { TranscriptionError, type TranscriptionProvider } from '../ai/ai.port';
import type { VideosService } from '../videos/videos.service';
import { normaliseMime, TranscriptsService } from './transcripts.service';
import { MAX_AUDIO_BYTES, MAX_CONCURRENT_TRANSCRIPTIONS } from './transcripts.constants';
import { QUOTAS } from '../common/constants/quotas';

const AUDIO = Buffer.from('fake-opus-bytes');

const RESULT = {
  language: 'en',
  segments: [{ start: 0, end: 2, text: 'Hello there' }],
  chapters: [{ start: 0, title: 'Intro' }],
  summary: 'A short summary.',
  title: 'A suggested title',
  model: 'gemini-3.6-flash',
};

function build(over: { enabled?: boolean; transcribe?: () => Promise<unknown> } = {}) {
  const fake = fakeDatabase();

  const provider = {
    enabled: over.enabled ?? true,
    model: 'gemini-3.6-flash',
    transcribe: vi.fn(over.transcribe ?? (() => Promise.resolve(RESULT))),
  } as unknown as TranscriptionProvider;

  const videos = {
    requireOwned: vi.fn(() => Promise.resolve(videoRow())),
  } as unknown as VideosService;

  return {
    fake,
    provider,
    videos,
    service: new TranscriptsService(fake.db, provider, videos),
  };
}

/** The background task is detached; this lets it settle before asserting. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * What `.returning()` hands back after the row is marked.
 *
 * The start time is not decoration: `effectiveStatus` reads it, so a row that
 * says `generating` with no timestamp is reported as `failed` — which is the
 * behaviour `transcript.response.spec.ts` pins, and the reason this fixture
 * cannot just be `videoRow({ transcriptStatus: 'generating' })`.
 */
const generatingRow = () =>
  videoRow({ transcriptStatus: 'generating', transcriptStartedAt: new Date() });

describe('TranscriptsService.start', () => {
  let ctx: ReturnType<typeof build>;

  beforeEach(() => {
    ctx = build();
    ctx.fake.update.mockReturnValue(queryResult([generatingRow()]));
    // `transcriptsUsed` — the only `select` on this path. Fresh account.
    ctx.fake.select.mockReturnValue(queryResult([{ used: 0 }]));
  });

  it('marks the row generating and answers before the model does', async () => {
    const response = await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');

    expect(response.status).toBe('generating');
    expect(response.transcript).toBeNull();
    await settle();
  });

  it('strips codec parameters off the content type before checking it', async () => {
    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg; codecs=opus');
    await settle();

    expect(ctx.provider.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'audio/ogg' }),
    );
  });

  it('refuses a container that is not on the allow-list', async () => {
    await expect(
      ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'application/zip'),
    ).rejects.toMatchObject({ status: 415, response: { error: 'unsupported_audio' } });
  });

  it('refuses an empty body', async () => {
    await expect(
      ctx.service.start(TEST_USER, TEST_VIDEO_ID, Buffer.alloc(0), 'audio/ogg'),
    ).rejects.toMatchObject({ status: 400, response: { error: 'empty_audio' } });
  });

  it('refuses a body past the proxy’s size ceiling', async () => {
    const huge = Buffer.alloc(MAX_AUDIO_BYTES + 1);

    await expect(
      ctx.service.start(TEST_USER, TEST_VIDEO_ID, huge, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 413, response: { error: 'audio_too_large' } });
  });

  /** A deployment with no key is a supported configuration, not a 500. */
  it('answers 503 when no provider is configured', async () => {
    const off = build({ enabled: false });

    await expect(
      off.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 503, response: { error: 'ai_disabled' } });
  });

  it('refuses a video that has not finished uploading', async () => {
    const draft = build();
    draft.videos.requireOwned = vi.fn(() => Promise.resolve(videoRow({ status: 'draft' })));

    await expect(
      draft.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 409, response: { error: 'video_not_ready' } });
  });

  /**
   * `hasAudio` comes from the container's own tracks at finalize, so this is the
   * recording's account of itself — and refusing here saves a call against a
   * daily quota to be told there was nothing to hear.
   */
  it('refuses a recording with no audio track, without calling the model', async () => {
    const silent = build();
    silent.videos.requireOwned = vi.fn(() => Promise.resolve(videoRow({ hasAudio: false })));
    silent.fake.update.mockReturnValue(queryResult([videoRow()]));

    await expect(
      silent.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 400, response: { error: 'no_audio' } });
    expect(silent.provider.transcribe).not.toHaveBeenCalled();
  });

  it('refuses a second run while one is already in flight', async () => {
    const running = build();
    running.videos.requireOwned = vi.fn(() =>
      Promise.resolve(
        videoRow({ transcriptStatus: 'generating', transcriptStartedAt: new Date() }),
      ),
    );

    await expect(
      running.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 409, response: { error: 'transcript_in_progress' } });
  });

  /** A stale `generating` row must not lock a video out of ever being retried. */
  it('allows a retry once the previous run has gone stale', async () => {
    const stale = build();
    stale.videos.requireOwned = vi.fn(() =>
      Promise.resolve(
        videoRow({
          transcriptStatus: 'generating',
          transcriptStartedAt: new Date(Date.now() - 60 * 60 * 1000),
        }),
      ),
    );
    stale.fake.update.mockReturnValue(queryResult([generatingRow()]));

    await expect(
      stale.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).resolves.toMatchObject({ status: 'generating' });
    await settle();
  });

  /**
   * Ten generations per account, and the check runs before anything is parsed
   * or sent — a request that cannot be honoured should not cost a model call to
   * discover that.
   */
  it('refuses once the account has used its ten generations', async () => {
    const spent = build();
    spent.fake.select.mockReturnValue(queryResult([{ used: QUOTAS.maxTranscriptsPerUser }]));

    await expect(
      spent.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 403, response: { error: 'transcript_quota_exceeded' } });
    expect(spent.provider.transcribe).not.toHaveBeenCalled();
  });

  it('allows the last one', async () => {
    const last = build();
    last.fake.select.mockReturnValue(queryResult([{ used: QUOTAS.maxTranscriptsPerUser - 1 }]));
    last.fake.update.mockReturnValue(queryResult([generatingRow()]));

    await expect(
      last.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).resolves.toMatchObject({ status: 'generating' });
    await settle();
  });

  /**
   * Each run holds its audio buffer for as long as the model takes, on a 512 MB
   * instance. Past the cap the honest answer is a 503 the caller can retry.
   */
  it('answers 503 once the instance is at its concurrency cap', async () => {
    const busy = build({ transcribe: () => new Promise(() => undefined) });
    busy.fake.update.mockReturnValue(queryResult([generatingRow()]));

    for (let i = 0; i < MAX_CONCURRENT_TRANSCRIPTIONS; i += 1) {
      await busy.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    }

    await expect(
      busy.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).rejects.toMatchObject({ status: 503, response: { error: 'ai_busy' } });
  });
});

describe('TranscriptsService — the background run', () => {
  it('stores the transcript and suggests a title without applying it', async () => {
    const ctx = build();
    const marked = queryResult([generatingRow()]);
    const stored = queryResult([videoRow()]);
    ctx.fake.update.mockReturnValueOnce(marked).mockReturnValueOnce(stored);
    const inserted = queryResult([]);
    ctx.fake.insert.mockReturnValueOnce(inserted);

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    expect(payloadOf(inserted, 'values')).toMatchObject({
      text: 'Hello there',
      model: 'gemini-3.6-flash',
      generatedBy: TEST_USER.id,
    });
    const patch = payloadOf(stored, 'set');
    expect(patch).toMatchObject({
      transcriptStatus: 'ready',
      summary: 'A short summary.',
      aiTitleSuggested: 'A suggested title',
    });
    // §12.3: never silently overwrite a title the owner typed.
    expect(patch).not.toHaveProperty('title');
  });

  /**
   * The allowance is spent on success and inside the same transaction as the
   * row it paid for — not at `start()`, where a provider failure would charge
   * for a transcript the user never received.
   */
  it('charges the account one generation, in the transaction that stores it', async () => {
    const ctx = build();
    const marked = queryResult([generatingRow()]);
    const stored = queryResult([videoRow()]);
    const charged = queryResult([]);
    ctx.fake.update
      .mockReturnValueOnce(marked)
      .mockReturnValueOnce(stored)
      .mockReturnValueOnce(charged);

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    expect(payloadOf(charged, 'set')).toHaveProperty('transcriptCount');
  });

  it('charges nothing when the model fails', async () => {
    const ctx = build({ transcribe: () => Promise.reject(new Error('socket hang up')) });
    ctx.fake.update.mockReturnValue(queryResult([generatingRow()]));

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    const charged = ctx.fake.update.mock.results
      .map((result) => payloadOf(result.value, 'set'))
      .filter((patch) => patch && 'transcriptCount' in patch);
    expect(charged).toHaveLength(0);
  });

  /**
   * Silence comes back as a valid, empty response. Storing it would put an empty
   * row in the search index and render a transcript panel with no lines.
   */
  it('records an empty result as a failure rather than storing it', async () => {
    const ctx = build({ transcribe: () => Promise.resolve({ ...RESULT, segments: [] }) });
    const marked = queryResult([generatingRow()]);
    const failed = queryResult([]);
    ctx.fake.update.mockReturnValueOnce(marked).mockReturnValueOnce(failed);

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    expect(payloadOf(failed, 'set')).toMatchObject({
      transcriptStatus: 'failed',
      transcriptError: 'no_speech',
    });
    expect(ctx.fake.insert).not.toHaveBeenCalled();
  });

  it('stores the provider’s error code so the UI can explain it', async () => {
    const ctx = build({
      transcribe: () => Promise.reject(new TranscriptionError('timed_out', 'too slow')),
    });
    const marked = queryResult([generatingRow()]);
    const failed = queryResult([]);
    ctx.fake.update.mockReturnValueOnce(marked).mockReturnValueOnce(failed);

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    expect(payloadOf(failed, 'set')).toMatchObject({ transcriptError: 'timed_out' });
  });

  it('falls back to provider_error for anything that is not a TranscriptionError', async () => {
    const ctx = build({ transcribe: () => Promise.reject(new Error('socket hang up')) });
    const marked = queryResult([generatingRow()]);
    const failed = queryResult([]);
    ctx.fake.update.mockReturnValueOnce(marked).mockReturnValueOnce(failed);

    await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
    await settle();

    expect(payloadOf(failed, 'set')).toMatchObject({ transcriptError: 'provider_error' });
  });

  /** A failed run must give its slot back, or the instance drifts to zero capacity. */
  it('releases its concurrency slot when the run fails', async () => {
    const ctx = build({ transcribe: () => Promise.reject(new Error('nope')) });
    ctx.fake.update.mockReturnValue(queryResult([generatingRow()]));

    for (let i = 0; i < MAX_CONCURRENT_TRANSCRIPTIONS + 2; i += 1) {
      await ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg');
      await settle();
    }

    await expect(
      ctx.service.start(TEST_USER, TEST_VIDEO_ID, AUDIO, 'audio/ogg'),
    ).resolves.toMatchObject({ status: 'generating' });
    await settle();
  });
});

describe('TranscriptsService.remove', () => {
  it('takes the summary and the suggestion with it', async () => {
    const ctx = build();
    const cleared = queryResult([]);
    ctx.fake.update.mockReturnValueOnce(cleared);

    await ctx.service.remove(TEST_USER, TEST_VIDEO_ID);

    expect(ctx.fake.delete).toHaveBeenCalled();
    expect(payloadOf(cleared, 'set')).toMatchObject({
      transcriptStatus: 'none',
      summary: null,
      aiTitleSuggested: null,
    });
  });
});

describe('TranscriptsService.applyMetadata', () => {
  it('applies the suggestion when it is accepted', async () => {
    const ctx = build();
    ctx.videos.requireOwned = vi.fn(() =>
      Promise.resolve(videoRow({ title: 'Untitled recording', aiTitleSuggested: 'Sprint demo' })),
    );
    const builder = queryResult([videoRow({ title: 'Sprint demo' })]);
    ctx.fake.update.mockReturnValueOnce(builder);

    await ctx.service.applyMetadata(TEST_USER, TEST_VIDEO_ID, { acceptTitle: true });

    expect(payloadOf(builder, 'set')).toMatchObject({
      title: 'Sprint demo',
      aiTitleSuggested: null,
    });
  });

  /** Dismissing still clears it, or the suggestion returns on the next page load. */
  it('keeps the existing title but clears the suggestion when it is dismissed', async () => {
    const ctx = build();
    ctx.videos.requireOwned = vi.fn(() =>
      Promise.resolve(videoRow({ title: 'Mine', aiTitleSuggested: 'Sprint demo' })),
    );
    const builder = queryResult([videoRow({ title: 'Mine' })]);
    ctx.fake.update.mockReturnValueOnce(builder);

    await ctx.service.applyMetadata(TEST_USER, TEST_VIDEO_ID, { acceptTitle: false });

    expect(payloadOf(builder, 'set')).toMatchObject({ title: 'Mine', aiTitleSuggested: null });
  });

  it('409s when there is nothing to accept', async () => {
    const ctx = build();

    await expect(
      ctx.service.applyMetadata(TEST_USER, TEST_VIDEO_ID, { acceptTitle: true }),
    ).rejects.toMatchObject({ status: 409, response: { error: 'no_suggestion' } });
  });
});

describe('normaliseMime', () => {
  it.each([
    ['audio/ogg', 'audio/ogg'],
    ['audio/ogg; codecs=opus', 'audio/ogg'],
    ['AUDIO/WAV', 'audio/wav'],
  ])('%s -> %s', (input, expected) => {
    expect(normaliseMime(input)).toBe(expected);
  });

  it.each([undefined, '', 'video/mp4', 'application/json'])('rejects %s', (input) => {
    expect(normaliseMime(input)).toBeNull();
  });
});
