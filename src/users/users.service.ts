import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { TRANSCRIPTION_PROVIDER, type TranscriptionProvider } from '../ai/ai.port';
import type { SessionUser } from '../auth/auth.service';
import { supportMediaTtl } from '../auth/support/support-session';
import { ErrorReporter } from '../common/observability/error-reporter';
import { AVATAR, QUOTAS } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { APP_STATE_ID, appState, userProfile } from '../db/schema';
import { StorageGovernorService } from '../governor/storage-governor.service';
import {
  avatarExtensionFor,
  isAvatarKeyFor,
  STORAGE_PROVIDER,
  storageKeys,
} from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import type {
  CompleteOnboardingInput,
  UpdatePreferencesInput,
} from './dto/complete-onboarding.dto';
import type { AvatarUploadUrlInput, UpdateProfileInput } from './dto/profile.dto';
import { loadUserProfile, type UserProfileRow } from './user-profile.repository';

/**
 * The shape `GET /me` answers with. It is the web app's single source of truth
 * for "who am I, have I finished onboarding, and may I record right now", so it
 * is fetched on every server render of a protected route — keep it one round
 * trip and free of anything expensive.
 */
export interface MeResponse {
  supportSession?: { expiresAt: string; remainingMs: number };
  user: {
    id: string;
    email: string;
    name: string;
    image: string | null;
    emailVerified: boolean;
  };
  profile: {
    displayName: string | null;
    /**
     * A **presigned GET**, minted on every read, or null for an account with no
     * picture. The row holds the object key; see `user_profile.avatar_key` for
     * why a URL is the one thing that must not be stored.
     */
    avatarUrl: string | null;
    defaultVisibility: UserProfileRow['defaultVisibility'];
    /** Whether a new recording gets a transcript without being asked (§12). */
    transcriptsEnabled: boolean;
  };
  /**
   * Split out from `profile` because it is the one field routing depends on:
   * the web app sends a user to `/onboarding/*` if and only if this is false,
   * which is what stops a returning user being asked the same two questions
   * after every sign-in (§20 Phase 1).
   */
  onboarding: {
    completed: boolean;
    completedAt: string | null;
  };
  /**
   * The allowance, and how much of it is gone.
   *
   * `videoCount` against `maxVideos` is the limit; `maxVideoDurationSec` is the
   * other half of it and is sent so the web app never has to hard-code "5
   * minutes" of its own. `storageBytes` is reported but **not** capped — see
   * the note on `QUOTAS` — so there is deliberately no `maxStorageBytes` here
   * for a meter to divide by.
   *
   * `transcriptCount` looks like a third of the same thing and behaves
   * differently: it counts generations, it is never given back, and the two
   * meters therefore need different copy. See `user_profile.transcript_count`.
   */
  usage: {
    videoCount: number;
    maxVideos: number;
    maxVideoDurationSec: number;
    storageBytes: number;
    transcriptCount: number;
    maxTranscripts: number;
  };
  /**
   * The global upload kill switch (§2.6.4 step 6). Advisory here: it exists so
   * the recorder can refuse to arm *before* a five-minute take rather than
   * failing the upload after it. The enforcing read is the `FOR UPDATE` one
   * inside `upload/init`, which Phase 2 adds.
   */
  uploadsEnabled: boolean;
  /**
   * Whether this deployment has an AI provider configured at all (§12).
   *
   * Separate from `profile.transcriptsEnabled`, and the pair is what lets the
   * web app render three distinct states rather than two: the feature does not
   * exist here (`aiEnabled: false` — hide it entirely, including the Settings
   * toggle, because a switch for something that cannot happen is worse than no
   * switch), the user has it off, and the user has it on. Derived from
   * `GENAI_API_KEY` being set, so a deployment without a key is a coherent
   * product rather than a broken one.
   */
  aiEnabled: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly ai: TranscriptionProvider,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly governor: StorageGovernorService,
    private readonly errors: ErrorReporter = new ErrorReporter(),
  ) {}

  async getMe(user: SessionUser): Promise<MeResponse> {
    const [profile, uploadsEnabled] = await Promise.all([
      loadUserProfile(this.db, user.id, user.name),
      this.uploadsEnabled(),
    ]);

    return this.toResponse(user, profile, uploadsEnabled);
  }

  /**
   * Marks onboarding finished and stores what it collected.
   *
   * Display name is intentionally absent here: Better Auth collected the name
   * at signup, `ensureUserProfile` used it to seed this row, and later edits go
   * through `PATCH /me/profile`. Onboarding now owns preferences only.
   *
   * `onboardingCompletedAt` is only stamped once: re-running the flow updates
   * the answers without rewriting the date, so it keeps meaning "when this
   * account first got through" rather than "when these fields last changed".
   */
  async completeOnboarding(user: SessionUser, input: CompleteOnboardingInput): Promise<MeResponse> {
    const existing = await loadUserProfile(this.db, user.id, user.name);

    const [updated] = await this.db
      .update(userProfile)
      .set({
        defaultVisibility: input.defaultVisibility,
        // The no-AI deployment has no transcript step. Keep that path opt-out
        // even if an older client submits a stale `true` value.
        transcriptsEnabled: this.ai.enabled ? input.transcriptsEnabled : false,
        onboardingCompletedAt: existing.onboardingCompletedAt ?? new Date(),
      })
      .where(eq(userProfile.userId, user.id))
      .returning();

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  /**
   * The Settings page's writes (`PATCH /me/preferences`).
   *
   * Only the fields that were sent are written, so toggling transcripts cannot
   * reset the default visibility to whatever the form last rendered. `existing`
   * is loaded first because it also creates the row if the sign-up hook's write
   * was the one that failed (see `user-profile.repository.ts`) — a settings save
   * is a bad place to discover an account has no profile.
   */
  async updatePreferences(user: SessionUser, input: UpdatePreferencesInput): Promise<MeResponse> {
    const existing = await loadUserProfile(this.db, user.id, user.name);

    const patch: Partial<typeof userProfile.$inferInsert> = {};
    if (input.transcriptsEnabled !== undefined) patch.transcriptsEnabled = input.transcriptsEnabled;
    if (input.defaultVisibility !== undefined) patch.defaultVisibility = input.defaultVisibility;

    const [updated] = await this.db
      .update(userProfile)
      .set(patch)
      .where(eq(userProfile.userId, user.id))
      .returning();

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  /**
   * The Account card's name field (`PATCH /me/profile`).
   *
   * Separate from `updatePreferences` for the reason in `profile.dto.ts`: this
   * is the name every viewer sees on every shared video, and a route called
   * "preferences" is the wrong place for it. The write is the same shape —
   * `existing` first so a profile row the sign-up hook failed to create is healed
   * rather than 500ing here (§5.2).
   */
  async updateProfile(user: SessionUser, input: UpdateProfileInput): Promise<MeResponse> {
    const existing = await loadUserProfile(this.db, user.id, user.name);

    const [updated] = await this.db
      .update(userProfile)
      .set({ displayName: input.displayName })
      .where(eq(userProfile.userId, user.id))
      .returning();

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  /**
   * Step one of a picture change: somewhere to write it, and nothing else.
   *
   * No row is touched here. An upload URL that had already changed the profile
   * would leave an account pointing at an object that may never arrive — so the
   * key is minted, handed out, and only becomes the user's avatar when
   * `commitAvatar` has seen the object with `HeadObject`. The cost is an
   * orphaned object if the client walks away mid-upload; `storage-sweeper.job.ts`
   * collects those.
   */
  async avatarUploadUrl(
    user: SessionUser,
    input: AvatarUploadUrlInput,
  ): Promise<{ key: string; url: string; expiresInSec: number; maxBytes: number }> {
    const ext = avatarExtensionFor(input.contentType);
    if (!ext) {
      // Unreachable through the DTO's enum; here because the two allow-lists are
      // in different files and only one of them derives the extension.
      throw new BadRequestException({
        error: 'unsupported_image_type',
        message: 'A profile picture must be a JPEG, PNG or WebP image.',
      });
    }

    const key = storageKeys.avatar(user.id, randomUUID(), ext);
    const url = await this.storage.signPutUrl(
      key,
      input.contentType,
      AVATAR.putUrlTtlSec,
      input.sizeBytes,
    );

    return { key, url, expiresInSec: AVATAR.putUrlTtlSec, maxBytes: AVATAR.maxBytes };
  }

  /**
   * Step two: verify the object, adopt it, and delete the one it replaces.
   *
   * The ordering matters and is the opposite of the obvious one. The row is
   * pointed at the new key **first**, and only then is the old object deleted —
   * so a crash in between leaves an orphan the sweeper collects, rather than an
   * account whose avatar key names an object that is already gone. One of those
   * failure modes costs 60 KB until a job runs; the other is a broken picture on
   * every page until someone uploads a new one.
   *
   * The size written to the ledger is `HeadObject`'s, never the declared one
   * (§2.6.4 invariant 3).
   */
  async commitAvatar(user: SessionUser, key: string): Promise<MeResponse> {
    if (!isAvatarKeyFor(user.id, key)) {
      throw new BadRequestException({
        error: 'invalid_avatar_key',
        message: 'That is not an upload this account started.',
      });
    }

    const head = await this.storage.head(key);
    if (!head) {
      throw new BadRequestException({
        error: 'avatar_not_uploaded',
        message: "The image didn't finish uploading. Try again.",
      });
    }

    if (head.sizeBytes > AVATAR.maxBytes) {
      /**
       * Belt and braces: `Content-Length` is signed into the PUT, so B2 has
       * already refused anything of a different size. This is the check that
       * survives a provider which does not enforce it — the same reasoning that
       * keeps the part-count ceiling around next to the signed length (§2.6.3).
       */
      await this.storage.delete(key).catch(() => undefined);
      throw new BadRequestException({
        error: 'avatar_too_large',
        message: `A profile picture may not exceed ${AVATAR.maxBytes} bytes.`,
      });
    }

    const existing = await loadUserProfile(this.db, user.id, user.name);
    const previousKey = existing.avatarKey;
    const previousBytes = existing.avatarBytes;

    const [updated] = await this.db
      .update(userProfile)
      .set({ avatarKey: key, avatarBytes: head.sizeBytes })
      .where(eq(userProfile.userId, user.id))
      .returning();

    await this.governor.recordAddition(head.sizeBytes);

    if (previousKey && previousKey !== key) {
      await this.discardAvatarObject(previousKey, previousBytes);
    }

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  /** Back to initials. Same ordering as a replacement: row first, object second. */
  async removeAvatar(user: SessionUser): Promise<MeResponse> {
    const existing = await loadUserProfile(this.db, user.id, user.name);

    if (!existing.avatarKey) return this.toResponse(user, existing, await this.uploadsEnabled());

    const [updated] = await this.db
      .update(userProfile)
      .set({ avatarKey: null, avatarBytes: 0 })
      .where(eq(userProfile.userId, user.id))
      .returning();

    await this.discardAvatarObject(existing.avatarKey, existing.avatarBytes);

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  /**
   * Deletes an avatar object and hands its bytes back.
   *
   * A failed delete is logged and swallowed rather than thrown: the row already
   * says the object is not this account's picture any more, so failing the
   * request would report an error for a change that did happen. The ledger is
   * only credited when the object is actually gone, which leaves it
   * *over*-counting on failure — the safe direction, and the one the reconcile
   * corrects (§2.6.4 step 5).
   */
  private async discardAvatarObject(key: string, bytes: number): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.errors.capture(error, {
        feature: 'profile',
        operation: 'delete_previous_avatar',
        level: 'warning',
      });
      return;
    }
    await this.governor.recordDeletion(bytes);
  }

  private async toResponse(
    user: SessionUser,
    profile: UserProfileRow,
    uploadsEnabled: boolean,
  ): Promise<MeResponse> {
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image,
        emailVerified: user.emailVerified,
      },
      profile: {
        displayName: profile.displayName,
        avatarUrl: await this.signAvatar(
          profile.avatarKey,
          supportMediaTtl(user, AVATAR.getUrlTtlSec),
        ),
        defaultVisibility: profile.defaultVisibility,
        transcriptsEnabled: profile.transcriptsEnabled,
      },
      onboarding: {
        completed: profile.onboardingCompletedAt !== null,
        completedAt: profile.onboardingCompletedAt?.toISOString() ?? null,
      },
      usage: {
        videoCount: profile.videoCount,
        maxVideos: QUOTAS.maxVideosPerUser,
        maxVideoDurationSec: QUOTAS.maxVideoDurationSec,
        storageBytes: profile.storageBytes,
        transcriptCount: profile.transcriptCount,
        maxTranscripts: QUOTAS.maxTranscriptsPerUser,
      },
      uploadsEnabled,
      aiEnabled: this.ai.enabled,
      ...(user.supportSession && {
        supportSession: {
          expiresAt: user.supportSession.expiresAt.toISOString(),
          remainingMs: Math.max(0, user.supportSession.expiresAt.getTime() - Date.now()),
        },
      }),
    };
  }

  /**
   * A presigned GET for the avatar, or null.
   *
   * `GET /me` is on the critical path of every protected server render, so this
   * has to be free: it is an HMAC over a string, no network call and no round
   * trip to the bucket. Errors are swallowed to null — a signature that could not
   * be produced is a missing picture, not a failed session check, and the whole
   * app hangs off this response.
   */
  private async signAvatar(key: string | null, ttl: number): Promise<string | null> {
    if (!key || !ttl) return null;
    try {
      return await this.storage.signGetUrl(key, ttl);
    } catch (error) {
      this.errors.capture(error, {
        feature: 'profile',
        operation: 'sign_avatar',
        level: 'warning',
      });
      return null;
    }
  }

  /**
   * Reads the singleton ledger row (§5.9). Phase 2's storage governor takes
   * ownership of this table; until it exists, one plain read is the whole
   * dependency.
   *
   * A missing row means the seed in migration `0001` never ran. That is a
   * broken deployment rather than a full disk, and answering `false` would
   * disable recording for everyone on the strength of a bookkeeping gap — so it
   * reads as enabled and says so loudly. Nothing is at risk in doing that: the
   * gate that actually admits bytes is in `upload/init`, and it reads this row
   * under `FOR UPDATE` for itself.
   *
   * The `id = 1` is redundant against the `CHECK (id = 1)` constraint, which
   * already makes a second row impossible. It is there so the query says which
   * row it wants rather than "any row, there should only be one" — the same
   * predicate the governor's `FOR UPDATE` read will carry.
   */
  private async uploadsEnabled(): Promise<boolean> {
    const [state] = await this.db
      .select({ uploadsEnabled: appState.uploadsEnabled })
      .from(appState)
      .where(eq(appState.id, APP_STATE_ID))
      .limit(1);

    if (!state) {
      this.errors.captureMessage('The application storage state row is missing', {
        feature: 'storage',
        operation: 'read_upload_state',
        level: 'warning',
      });
      return true;
    }

    return state.uploadsEnabled;
  }
}
