import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { generateInviteToken } from '../common/ids';
import { DRIZZLE, type Database } from '../db/database.module';
import { videoAccess, videoViews } from '../db/schema';
import { VideosService } from '../videos/videos.service';
import type { CreateAccessInput } from './dto/access.dto';

export type GrantState =
  /** Minted, never opened. The owner still has to send the link. */
  | 'invited'
  /** Opened by a signed-in account, which is now the only one it works for. */
  | 'has_access'
  /** That account has actually watched — a view row exists (§9.3). */
  | 'viewed';

export interface AccessGrant {
  id: string;
  email: string;
  role: 'viewer' | 'commenter';
  state: GrantState;
  /**
   * The invite path, relative — `/v/:slug?invite=:token`. Built into an
   * absolute URL by the web app, which knows the origin the browser is on and
   * does not need this process to guess it.
   */
  invitePath: string;
  createdAt: string;
  claimedAt: string | null;
}

/**
 * Access grants for `restricted` videos.
 *
 * The whole design turns on one sentence from §9.3's amendment: with email
 * verification off, an address proves nothing, so **the token is the
 * credential**. A grant starts life bound to nobody; the first signed-in account
 * to open its link claims it, and from then on that account — and only that
 * account — holds it. Nothing in this file ever authorises on `email`.
 *
 * That also fixes the failure mode the original design had no answer for: an
 * invite forwarded to the wrong person could be claimed by them. It still can,
 * once, and then it is theirs and visibly so in the owner's access list, which
 * is a state the owner can see and revoke rather than one nobody can detect.
 */
@Injectable()
export class VideoAccessService {
  private readonly logger = new Logger(VideoAccessService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly videos: VideosService,
  ) {}

  /**
   * The guard's lookup: does this signed-in account hold a **claimed** grant?
   *
   * `isNull(claimedAt)` is not in the predicate because `userId` is only ever
   * written together with it — but the join is on `userId`, which is the column
   * that decides, and an unclaimed row has none.
   */
  async findGrant(
    videoId: string,
    userId: string,
  ): Promise<{ role: 'viewer' | 'commenter' } | null> {
    const [row] = await this.db
      .select({ role: videoAccess.role })
      .from(videoAccess)
      .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.userId, userId)))
      .limit(1);

    return row ?? null;
  }

  /** The owner's access list, with each grant's state (§9.3's UX detail). */
  async list(user: SessionUser, videoId: string): Promise<AccessGrant[]> {
    const video = await this.videos.requireOwned(user, videoId);

    const rows = await this.db
      .select({
        id: videoAccess.id,
        email: videoAccess.email,
        role: videoAccess.role,
        token: videoAccess.token,
        userId: videoAccess.userId,
        claimedAt: videoAccess.claimedAt,
        createdAt: videoAccess.createdAt,
        /**
         * "Has this person actually turned up?" — the question that makes the
         * missing email notification a non-issue, because the owner can see who
         * arrived rather than trusting that a message was delivered.
         */
        hasViewed: sql<boolean>`EXISTS (
          SELECT 1 FROM ${videoViews}
          WHERE ${videoViews.videoId} = ${videoAccess.videoId}
            AND ${videoViews.viewerId} = ${videoAccess.userId}
        )`,
      })
      .from(videoAccess)
      .where(eq(videoAccess.videoId, videoId))
      .orderBy(desc(videoAccess.createdAt));

    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      state: row.userId === null ? 'invited' : row.hasViewed ? 'viewed' : 'has_access',
      invitePath: invitePathFor(video.slug, row.token),
      createdAt: row.createdAt.toISOString(),
      claimedAt: row.claimedAt?.toISOString() ?? null,
    }));
  }

  /**
   * Mints an invite. **Idempotent per address**: asking twice for the same
   * person hands back the same link rather than a second one, because two live
   * tokens for one recipient is two things to revoke and one of them will be
   * forgotten.
   */
  async create(user: SessionUser, videoId: string, input: CreateAccessInput): Promise<AccessGrant> {
    const video = await this.videos.requireOwned(user, videoId);

    const [existing] = await this.db
      .select()
      .from(videoAccess)
      .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.email, input.email)))
      .limit(1);

    if (existing) {
      return {
        id: existing.id,
        email: existing.email,
        role: existing.role,
        state: existing.userId === null ? 'invited' : 'has_access',
        invitePath: invitePathFor(video.slug, existing.token),
        createdAt: existing.createdAt.toISOString(),
        claimedAt: existing.claimedAt?.toISOString() ?? null,
      };
    }

    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(videoAccess)
      .where(eq(videoAccess.videoId, videoId));

    if (count >= QUOTAS.maxAccessGrantsPerVideo) {
      throw new ForbiddenException({
        error: 'quota_grants_exceeded',
        message: `A video may have at most ${QUOTAS.maxAccessGrantsPerVideo} people on its access list.`,
      });
    }

    const [row] = await this.db
      .insert(videoAccess)
      .values({
        videoId,
        email: input.email,
        token: generateInviteToken(),
        role: input.role,
        invitedBy: user.id,
      })
      .returning();

    this.logger.log(`Invite minted for video ${videoId} (${input.role})`);

    return {
      id: row.id,
      email: row.email,
      role: row.role,
      state: 'invited',
      invitePath: invitePathFor(video.slug, row.token),
      createdAt: row.createdAt.toISOString(),
      claimedAt: null,
    };
  }

  /** Revokes a grant. Immediate: the guard reads this table on every request. */
  async revoke(user: SessionUser, videoId: string, grantId: string): Promise<void> {
    await this.videos.requireOwned(user, videoId);

    const deleted = await this.db
      .delete(videoAccess)
      .where(and(eq(videoAccess.id, grantId), eq(videoAccess.videoId, videoId)))
      .returning({ id: videoAccess.id });

    if (deleted.length === 0) {
      throw new NotFoundException({ error: 'grant_not_found', message: 'No such invite.' });
    }
  }

  /**
   * Redeems an invite token against the signed-in account (§9.3 steps 4–6, with
   * the token standing in for the email the plan could no longer trust).
   *
   * The `isNull(userId)` in the `WHERE` is the whole concurrency story: two
   * people racing to claim one forwarded link both run this update, exactly one
   * row is matched, and the loser gets the same answer as anyone arriving late.
   * Claiming is deliberately not idempotent across accounts — an invite that
   * could be re-bound would be an invite that never really belonged to anyone.
   */
  async claim(user: SessionUser, videoId: string, token: string): Promise<{ claimed: boolean }> {
    const [grant] = await this.db
      .select()
      .from(videoAccess)
      .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.token, token)))
      .limit(1);

    if (!grant) {
      throw new NotFoundException({
        error: 'invite_not_found',
        message: 'That invite link is not valid for this video.',
      });
    }

    if (grant.userId === user.id) return { claimed: true };

    const updated = await this.db
      .update(videoAccess)
      .set({ userId: user.id, claimedAt: new Date() })
      .where(and(eq(videoAccess.id, grant.id), isNull(videoAccess.userId)))
      .returning({ id: videoAccess.id });

    if (updated.length === 0) {
      throw new ConflictException({
        error: 'invite_already_claimed',
        message: 'That invite link has already been used by another account.',
      });
    }

    this.logger.log(`Invite ${grant.id} claimed by ${user.id}`);
    return { claimed: true };
  }
}

function invitePathFor(slug: string, token: string): string {
  return `/v/${slug}?invite=${token}`;
}
