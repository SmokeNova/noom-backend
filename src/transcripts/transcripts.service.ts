import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import {
  TRANSCRIPTION_PROVIDER,
  TranscriptionError,
  type TranscriptionProvider,
} from '../ai/ai.port';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { transcripts, userProfile, videos } from '../db/schema';
import type { VideoAccessContext } from '../sharing/video-access.guard';
import { VideosService } from '../videos/videos.service';
import type { VideoRow } from '../videos/video.response';
import type { AiMetadataInput } from './dto/transcript.dto';
import {
  toTranscriptResponse,
  effectiveStatus,
  type TranscriptResponse,
} from './transcript.response';
import {
  AUDIO_MIME_TYPES,
  MAX_AUDIO_BYTES,
  MAX_CONCURRENT_TRANSCRIPTIONS,
} from './transcripts.constants';

/**
 * Transcripts, chapters and AI titles (§12), generated on this server.
 *
 * ── The architectural change from the plan ──────────────────────────────────
 *
 * §12 built this in the browser on Puter.js, where the *user's* AI credits paid
 * for it and the finished transcript was POSTed back. This does it here, with
 * the project's own API key. That inverts three things worth naming, because
 * each one removed a caveat the plan had to write down:
 *
 *  - **§12.4 point 1 is gone.** No second sign-in, no third-party account, no
 *    "we never see your credentials" to explain — because there is nothing to
 *    connect.
 *  - **§12.4 point 3 is structural rather than enforced.** "Only the owner can
 *    trigger it, or a viewer's credits get spent on someone else's video" was a
 *    rule about *whose money*; the owner check below is now about whose video.
 *  - **§13.4's forgery half is gone.** Nobody can POST a transcript, so nobody
 *    can post a fabricated one. What survives is the other half — a language
 *    model's output still has to be validated before it is stored, which is
 *    `ai/transcript.schema.ts`.
 *
 * §12.4 point 2 survives intact and gets worse, not better: generation no longer
 * dies when the tab closes, it dies when the *process* restarts. See
 * `TRANSCRIPT_STALE_MS`.
 *
 * ── What the browser still does ─────────────────────────────────────────────
 *
 * Extracts the audio. §12.2 step 3 called that "not optional" for a size limit,
 * and it is doubly so now: the recording is ~95 MB and this API is a 512 MB
 * instance whose entire viability rests on video bytes never passing through it
 * (§2.4.2). What arrives is ~1.2 MB of Opus.
 */
@Injectable()
export class TranscriptsService {
  private readonly logger = new Logger(TranscriptsService.name);
  /** In-flight generations in this process. See `MAX_CONCURRENT_TRANSCRIPTIONS`. */
  private inFlight = 0;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly provider: TranscriptionProvider,
    private readonly videos: VideosService,
  ) {}

  get enabled(): boolean {
    return this.provider.enabled;
  }

  /**
   * Accepts the audio and answers immediately (§16 `POST /videos/:id/transcript`).
   *
   * **202 and a background task, not a 200 when it is done.** The call takes
   * ~10 s for a five-minute recording, and every hop in front of this one has a
   * shorter patience than that: the web app's proxy gives up at 15 s, and
   * Vercel's function limit sits behind it. A request that blocks on the model
   * would be a race between the answer and a gateway timeout — and the timeout
   * would win exactly when the model was being slow, which is when the user most
   * needs the run to survive.
   *
   * The refusals are all before the spawn, in the order that costs least: a
   * video with no audio track never reaches the network, a duplicate run never
   * takes the second slot, and a full instance says so instead of accepting work
   * it cannot hold.
   */
  async start(
    user: SessionUser,
    videoId: string,
    audio: Buffer,
    contentType: string | undefined,
  ): Promise<TranscriptResponse> {
    const video = await this.videos.requireOwned(user, videoId);

    if (!this.provider.enabled) {
      throw new ServiceUnavailableException({
        error: 'ai_disabled',
        message: 'Transcripts are not available on this deployment.',
      });
    }

    if (video.status !== 'ready') {
      throw new ConflictException({
        error: 'video_not_ready',
        message: 'This recording has not finished uploading yet.',
      });
    }

    /**
     * The allowance, checked before anything is parsed and long before anything
     * is sent. Ten generations per account, and they are not returned by
     * deleting the transcript or the video — see `user_profile.transcript_count`
     * for why this rations something different from `maxVideosPerUser`.
     */
    const used = await this.transcriptsUsed(user.id);
    if (used >= QUOTAS.maxTranscriptsPerUser) {
      throw new ForbiddenException({
        error: 'transcript_quota_exceeded',
        message: `You've used all ${QUOTAS.maxTranscriptsPerUser} transcripts on this account.`,
      });
    }

    /**
     * `hasAudio` is set at finalize from the container's own tracks, so this is
     * the recording's own account of itself rather than a guess. Refusing here
     * saves a request against a daily quota to be told there is nothing to hear.
     */
    if (!video.hasAudio) {
      await this.fail(videoId, 'no_audio');
      throw new BadRequestException({
        error: 'no_audio',
        message: 'This recording has no audio to transcribe.',
      });
    }

    const mimeType = normaliseMime(contentType);
    if (!mimeType) {
      throw new UnsupportedMediaTypeException({
        error: 'unsupported_audio',
        message: `Unsupported audio format. Expected one of: ${AUDIO_MIME_TYPES.join(', ')}.`,
      });
    }

    if (audio.length === 0) {
      throw new BadRequestException({ error: 'empty_audio', message: 'No audio was uploaded.' });
    }
    if (audio.length > MAX_AUDIO_BYTES) {
      throw new PayloadTooLargeException({
        error: 'audio_too_large',
        message: 'That audio track is too large to transcribe.',
      });
    }

    if (effectiveStatus(video) === 'generating') {
      throw new ConflictException({
        error: 'transcript_in_progress',
        message: 'A transcript is already being generated for this recording.',
      });
    }

    if (this.inFlight >= MAX_CONCURRENT_TRANSCRIPTIONS) {
      throw new ServiceUnavailableException({
        error: 'ai_busy',
        message: 'Too many transcripts are being generated right now. Try again in a moment.',
      });
    }

    this.inFlight += 1;
    const [marked] = await this.db
      .update(videos)
      .set({
        transcriptStatus: 'generating',
        transcriptStartedAt: new Date(),
        transcriptError: null,
        updatedAt: new Date(),
      })
      .where(eq(videos.id, videoId))
      .returning();

    /**
     * Deliberately not awaited. `void` rather than a bare call so the lint rule
     * that catches accidental floating promises stays on for everything else,
     * and the `catch` is here because an unhandled rejection in a detached task
     * takes the process down.
     */
    void this.run(marked, user.id, audio, mimeType).catch((error: unknown) => {
      this.logger.error(`Transcript task crashed for ${videoId}`, error);
    });

    return toTranscriptResponse(marked, null);
  }

  /**
   * Generations spent by this account, from the profile counter rather than
   * `count(*)` over `transcripts` — the two disagree the moment anything is
   * deleted, and the counter is the one that is right. Zero if the profile row
   * has not been created yet, which the read path repairs on its own (§5.2).
   */
  private async transcriptsUsed(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ used: userProfile.transcriptCount })
      .from(userProfile)
      .where(eq(userProfile.userId, userId))
      .limit(1);

    return row?.used ?? 0;
  }

  /**
   * The background half. Nothing here throws to a caller — the only way it
   * reports is by writing the row, because by now the HTTP response is long
   * gone.
   */
  private async run(
    video: VideoRow,
    userId: string,
    audio: Buffer,
    mimeType: string,
  ): Promise<void> {
    const startedAt = Date.now();

    try {
      const result = await this.provider.transcribe({
        audio,
        mimeType,
        durationMs: video.durationMs,
      });

      /**
       * A recording of pure silence comes back as a valid response with nothing
       * in it. Storing that would put an empty row in the search index and show
       * a transcript panel with no lines; `failed` with a code the UI can
       * explain is the truthful outcome.
       */
      if (result.segments.length === 0) {
        await this.fail(video.id, 'no_speech');
        return;
      }

      const text = result.segments.map((s) => s.text).join(' ');

      await this.db.transaction(async (tx) => {
        await tx
          .insert(transcripts)
          .values({
            videoId: video.id,
            language: result.language,
            text,
            segments: result.segments,
            chapters: result.chapters,
            model: result.model,
            generatedBy: userId,
          })
          /**
           * Upsert rather than delete-then-insert: regenerating replaces the
           * document, and a window where the video is `ready` with no transcript
           * row behind it is a window where the watch page renders an empty
           * panel.
           */
          .onConflictDoUpdate({
            target: transcripts.videoId,
            set: {
              language: result.language,
              text,
              segments: result.segments,
              chapters: result.chapters,
              model: result.model,
              generatedBy: userId,
              createdAt: new Date(),
            },
          });

        await tx
          .update(videos)
          .set({
            transcriptStatus: 'ready',
            transcriptStartedAt: null,
            transcriptError: null,
            summary: result.summary,
            /**
             * The title is *suggested* and never applied (§12.3). The owner may
             * have typed one before pressing generate, and silently replacing it
             * would be the one thing a transcript feature must not do to a
             * library. `POST /videos/:id/ai-metadata` is where a click accepts it.
             */
            aiTitleSuggested: result.title,
            updatedAt: new Date(),
          })
          .where(eq(videos.id, video.id));

        /**
         * The quota is spent **here**, on success, and in the same transaction
         * as the row it paid for.
         *
         * Not at `start()`: a `provider_error` or a timeout would then cost the
         * user a generation they never received, which is the one way a
         * ten-shot allowance can feel unfair. Not afterwards either — a crash
         * between the write and the increment would hand out a free one.
         *
         * The check at `start()` and this increment are not atomic with respect
         * to each other, so two runs that begin while the count is at nine can
         * both land: the account ends on eleven. That overrun is bounded by
         * `MAX_CONCURRENT_TRANSCRIPTIONS`, costs one extra free-tier request,
         * and errs toward the user. A reservation ledger would close it and is
         * not worth building for a counter that stops at ten.
         */
        await tx
          .update(userProfile)
          .set({ transcriptCount: sql`${userProfile.transcriptCount} + 1` })
          .where(eq(userProfile.userId, userId));
      });

      this.logger.log(
        `Transcript ready for ${video.id} — ${result.segments.length} segment(s), ` +
          `${result.chapters.length} chapter(s), ${Date.now() - startedAt}ms`,
      );
    } catch (error) {
      const code = error instanceof TranscriptionError ? error.code : 'provider_error';
      /**
       * The message is logged as well as the code, because `provider_error` is
       * the bucket everything unrecognised falls into — without the message an
       * operator can see that generation failed and nothing about why.
       */
      this.logger.warn(
        `Transcript failed for ${video.id}: ${code} — ${error instanceof Error ? error.message : String(error)}`,
      );
      await this.fail(video.id, code);
    } finally {
      this.inFlight -= 1;
    }
  }

  /** The owner's read. */
  async getOwned(user: SessionUser, videoId: string): Promise<TranscriptResponse> {
    const video = await this.videos.requireOwned(user, videoId);
    return toTranscriptResponse(video, await this.load(videoId));
  }

  /**
   * The viewer's read, behind `VideoAccessGuard`.
   *
   * Takes the `VideoAccessContext` the guard resolved rather than a slug, for
   * the reason `CommentsService` does: a module that cannot look a video up by
   * slug cannot accidentally answer for one the caller was never let into.
   */
  async getForViewer(access: VideoAccessContext): Promise<TranscriptResponse> {
    return toTranscriptResponse(access.video, await this.load(access.video.id));
  }

  /**
   * Removes the transcript and everything derived from it.
   *
   * The summary and the suggested title go with it, and that is the point: they
   * are statements *about* the transcript, so leaving a summary of a document
   * the user deleted behind would be the deletion not meaning what it says.
   * A title the owner already **accepted** stays — it is theirs now, and it is
   * on the video, not on the transcript.
   */
  async remove(user: SessionUser, videoId: string): Promise<void> {
    await this.videos.requireOwned(user, videoId);

    /**
     * **`transcript_count` is deliberately not decremented here.** Deleting the
     * document does not un-spend the model call that produced it, and refunding
     * would make the cap bypassable by deleting and regenerating. The UI warns
     * before this is reached.
     */
    await this.db.transaction(async (tx) => {
      await tx.delete(transcripts).where(eq(transcripts.videoId, videoId));
      await tx
        .update(videos)
        .set({
          transcriptStatus: 'none',
          transcriptStartedAt: null,
          transcriptError: null,
          summary: null,
          aiTitleSuggested: null,
          updatedAt: new Date(),
        })
        .where(eq(videos.id, videoId));
    });
  }

  /**
   * Accepts or dismisses the suggested title (§16 `POST /videos/:id/ai-metadata`).
   *
   * §16 sketched this as `{ title?, summary?, chapters? }` — a client sending
   * the AI's output up, because on Puter.js the client was where the AI ran.
   * With generation on this side there is nothing for a client to send, and the
   * one decision left is the human one §12.3 describes: the owner sees a
   * suggestion and takes it or does not. Either way the suggestion is cleared,
   * so a dismissed title does not reappear on the next page load.
   */
  async applyMetadata(
    user: SessionUser,
    videoId: string,
    input: AiMetadataInput,
  ): Promise<{ title: string }> {
    const video = await this.videos.requireOwned(user, videoId);

    if (!video.aiTitleSuggested) {
      throw new ConflictException({
        error: 'no_suggestion',
        message: 'There is no suggested title for this recording.',
      });
    }

    const [updated] = await this.db
      .update(videos)
      .set({
        title: input.acceptTitle ? video.aiTitleSuggested : video.title,
        aiTitleSuggested: null,
        updatedAt: new Date(),
      })
      .where(eq(videos.id, videoId))
      .returning();

    return { title: updated.title };
  }

  private async load(videoId: string) {
    const [row] = await this.db
      .select()
      .from(transcripts)
      .where(eq(transcripts.videoId, videoId))
      .limit(1);
    return row ?? null;
  }

  private async fail(videoId: string, code: string): Promise<void> {
    await this.db
      .update(videos)
      .set({
        transcriptStatus: 'failed',
        transcriptStartedAt: null,
        transcriptError: code,
        updatedAt: new Date(),
      })
      .where(eq(videos.id, videoId));
  }
}

/**
 * `audio/ogg; codecs=opus` → `audio/ogg`, or null if it is not on the list.
 *
 * Parameters are stripped before the lookup for the same reason
 * `videoExtensionFor` does it: the browser appends codec parameters, and a
 * lookup table keyed on the full header would reject a perfectly ordinary
 * request for having been specific.
 */
export function normaliseMime(contentType: string | undefined): string | null {
  if (!contentType) return null;
  const base = contentType.split(';')[0].trim().toLowerCase();
  return (AUDIO_MIME_TYPES as readonly string[]).includes(base) ? base : null;
}
