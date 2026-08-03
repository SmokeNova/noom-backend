import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { APP_STATE_ID, appState, userProfile } from '../db/schema';
import type { CompleteOnboardingInput } from './dto/complete-onboarding.dto';
import { loadUserProfile, type UserProfileRow } from './user-profile.repository';

/**
 * The shape `GET /me` answers with. It is the web app's single source of truth
 * for "who am I, have I finished onboarding, and may I record right now", so it
 * is fetched on every server render of a protected route — keep it one round
 * trip and free of anything expensive.
 */
export interface MeResponse {
  user: {
    id: string;
    email: string;
    name: string;
    image: string | null;
    emailVerified: boolean;
  };
  profile: {
    displayName: string | null;
    avatarUrl: string | null;
    role: string | null;
    workspaceName: string | null;
    defaultVisibility: UserProfileRow['defaultVisibility'];
  };
  /**
   * Split out from `profile` because it is the one field routing depends on:
   * the web app sends a user to `/onboarding/*` if and only if this is false,
   * which is what stops a returning user being asked the same three questions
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
   */
  usage: {
    videoCount: number;
    maxVideos: number;
    maxVideoDurationSec: number;
    storageBytes: number;
  };
  /**
   * The global upload kill switch (§2.6.4 step 6). Advisory here: it exists so
   * the recorder can refuse to arm *before* a five-minute take rather than
   * failing the upload after it. The enforcing read is the `FOR UPDATE` one
   * inside `upload/init`, which Phase 2 adds.
   */
  uploadsEnabled: boolean;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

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
   * `onboardingCompletedAt` is only stamped once: re-running the flow (which
   * the web app allows by navigating straight to `/onboarding/profile`) updates
   * the answers without rewriting the date, so it keeps meaning "when this
   * account first got through" rather than "when these fields last changed".
   */
  async completeOnboarding(user: SessionUser, input: CompleteOnboardingInput): Promise<MeResponse> {
    const existing = await loadUserProfile(this.db, user.id, user.name);

    const [updated] = await this.db
      .update(userProfile)
      .set({
        displayName: input.displayName,
        role: input.role ?? null,
        workspaceName: input.workspaceName ?? null,
        defaultVisibility: input.defaultVisibility,
        onboardingCompletedAt: existing.onboardingCompletedAt ?? new Date(),
      })
      .where(eq(userProfile.userId, user.id))
      .returning();

    return this.toResponse(user, updated ?? existing, await this.uploadsEnabled());
  }

  private toResponse(
    user: SessionUser,
    profile: UserProfileRow,
    uploadsEnabled: boolean,
  ): MeResponse {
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
        avatarUrl: profile.avatarUrl,
        role: profile.role,
        workspaceName: profile.workspaceName,
        defaultVisibility: profile.defaultVisibility,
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
      },
      uploadsEnabled,
    };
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
      this.logger.warn('app_state has no row — reporting uploads as enabled (see migration 0001)');
      return true;
    }

    return state.uploadsEnabled;
  }
}
