import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import type { SessionUser } from '../auth/auth.service';
import { DRIZZLE, type Database } from '../db/database.module';
import { user as userTable, userProfile, videos, videoViews } from '../db/schema';
import type { Env } from '../config/env.schema';
import { initialsOf } from '../sharing/watch.response';
import type { VideoAccessContext } from '../sharing/video-access.guard';
import { VideosService } from '../videos/videos.service';
import type { HeartbeatInput } from './dto/view.dto';
import { resolveViewer } from './viewer-identity';

/** §11.2 step 4. A return visit inside this window updates the same row. */
export const VIEW_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** §11.3's engagement graph: `maxPositionMs` bucketed across the duration. */
export const RETENTION_BUCKETS = 20;

export interface ViewSessionResponse {
  /**
   * Null when the view was not counted — which today means exactly one thing:
   * the owner is watching their own video. The player reads a null as "do not
   * send heartbeats", so the owner's own replays cost nothing at all.
   */
  viewSessionId: string | null;
}

export interface NamedViewer {
  userId: string;
  name: string;
  initials: string;
  watchedMs: number;
  maxPositionMs: number;
  completed: boolean;
  lastSeenAt: string;
}

export interface AnalyticsResponse {
  /** Total plays: one per session start, deduped inside 24 h (§11.2 step 5). */
  viewCount: number;
  /** Distinct identities that have ever started a session. */
  uniqueViewCount: number;
  /** Mean of `maxPositionMs / durationMs`, 0–1. Null with nothing to average. */
  averageWatchThrough: number | null;
  completionRate: number | null;
  namedViewers: NamedViewer[];
  anonymousViewers: number;
  /** `RETENTION_BUCKETS` counts of viewers who reached at least that far. */
  retention: number[];
}

/**
 * View sessions, heartbeats, and what the owner sees (§11).
 *
 * The shape worth holding: a "view" is a **row per viewer per day**, not a row
 * per play. That is what makes the numbers on a card mean something — a page
 * refreshed four times is one person who watched, and counting it as four would
 * turn the library into a measure of how often somebody hit reload.
 */
@Injectable()
export class ViewsService {
  private readonly logger = new Logger(ViewsService.name);
  private readonly ipHashSalt: string | undefined;
  private readonly secureCookies: boolean;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly videos: VideosService,
    config: ConfigService<Env, true>,
  ) {
    this.ipHashSalt = config.get('IP_HASH_SALT', { infer: true });
    this.secureCookies = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  /**
   * Starts (or resumes) a view session — §11.2 steps 1, 4, 5 and 6.
   *
   * **The owner is never counted.** Loom does not count its own either, and the
   * reason is not politeness: an owner opens their own video far more often than
   * anyone else does, so counting them makes every number a measure of the
   * owner's own editing rather than of the audience.
   */
  async start(
    access: VideoAccessContext,
    user: SessionUser | null,
    req: Request,
    res: Response,
  ): Promise<ViewSessionResponse> {
    if (access.role === 'owner') return { viewSessionId: null };

    const identity = resolveViewer(req, res, user?.id ?? null, this.ipHashSalt, this.secureCookies);
    const videoId = access.video.id;
    const identityMatch = user?.id
      ? eq(videoViews.viewerId, user.id)
      : eq(videoViews.anonId, identity.anonId);

    const [recent] = await this.db
      .select({ id: videoViews.id })
      .from(videoViews)
      .where(
        and(
          eq(videoViews.videoId, videoId),
          identityMatch,
          gte(videoViews.startedAt, new Date(Date.now() - VIEW_DEDUPE_WINDOW_MS)),
        ),
      )
      .orderBy(desc(videoViews.startedAt))
      .limit(1);

    if (recent) {
      // Same person, same day: keep the row and let the heartbeats accumulate
      // into it. No counter moves, which is the whole point of the window.
      await this.db
        .update(videoViews)
        .set({ lastSeenAt: new Date() })
        .where(eq(videoViews.id, recent.id));
      return { viewSessionId: recent.id };
    }

    /**
     * Whether this identity has *ever* watched decides `uniqueViewCount`, while
     * the 24-hour window above decides `viewCount`. Two different questions:
     * "how many plays" and "how many people", and a single window cannot answer
     * both — someone returning next week is a new play by the same person.
     */
    const [ever] = await this.db
      .select({ id: videoViews.id })
      .from(videoViews)
      .where(and(eq(videoViews.videoId, videoId), identityMatch))
      .limit(1);

    const created = await this.db.transaction(async (tx) => {
      const [active] = await tx
        .update(videos)
        .set({
          viewCount: sql`${videos.viewCount} + 1`,
          uniqueViewCount: ever
            ? sql`${videos.uniqueViewCount}`
            : sql`${videos.uniqueViewCount} + 1`,
        })
        .where(and(eq(videos.id, videoId), isNull(videos.deletedAt)))
        .returning({ id: videos.id });
      if (!active) {
        throw new NotFoundException({ error: 'video_not_found', message: 'Recording not found.' });
      }

      const [row] = await tx
        .insert(videoViews)
        .values({
          videoId,
          viewerId: identity.userId,
          anonId: identity.anonId,
          ipHash: identity.ipHash,
          country: identity.country,
        })
        .returning({ id: videoViews.id });

      return row;
    });

    return { viewSessionId: created.id };
  }

  /**
   * Records progress (§11.2 steps 2–3).
   *
   * Two properties keep this honest. **The session is verified against the
   * caller's identity**, so a session id — which is a uuid the browser holds —
   * cannot be used by anyone else to inflate someone's watch time. And every
   * number moves by `GREATEST`, never by assignment: heartbeats can arrive out
   * of order (the `sendBeacon` on unload routinely overtakes the last timer
   * tick), and an in-order-only implementation would let the final flush *lower*
   * the furthest position reached.
   */
  async heartbeat(
    viewSessionId: string,
    input: HeartbeatInput,
    user: SessionUser | null,
    req: Request,
    res: Response,
  ): Promise<void> {
    const identity = resolveViewer(req, res, user?.id ?? null, this.ipHashSalt, this.secureCookies);

    const [row] = await this.db
      .select({ id: videoViews.id, viewerId: videoViews.viewerId, anonId: videoViews.anonId })
      .from(videoViews)
      .where(eq(videoViews.id, viewSessionId))
      .limit(1);

    const isMine =
      row && (row.viewerId ? row.viewerId === user?.id : row.anonId === identity.anonId);

    if (!isMine) {
      // 404 rather than 403: a session id that is not yours is a session id that
      // does not exist, as far as you are concerned.
      throw new NotFoundException({ error: 'view_not_found', message: 'View session not found.' });
    }

    await this.db
      .update(videoViews)
      .set({
        watchedMs: sql`GREATEST(${videoViews.watchedMs}, ${input.watchedMs})`,
        maxPositionMs: sql`GREATEST(${videoViews.maxPositionMs}, ${input.positionMs})`,
        completed: sql`${videoViews.completed} OR ${input.completed}`,
        lastSeenAt: new Date(),
      })
      .where(eq(videoViews.id, viewSessionId));
  }

  /**
   * The owner's analytics panel (§11.3).
   *
   * Named viewers are the feature that makes this useful at work, and they are
   * only ever people who were signed in — an anonymous viewer rolls up into a
   * count. There is deliberately no way to turn an `anonId` back into a person.
   */
  async analytics(user: SessionUser, videoId: string): Promise<AnalyticsResponse> {
    const video = await this.videos.requireOwned(user, videoId);

    const rows = await this.db
      .select({
        viewerId: videoViews.viewerId,
        watchedMs: videoViews.watchedMs,
        maxPositionMs: videoViews.maxPositionMs,
        completed: videoViews.completed,
        lastSeenAt: videoViews.lastSeenAt,
        name: userTable.name,
        displayName: userProfile.displayName,
      })
      .from(videoViews)
      .leftJoin(userTable, eq(userTable.id, videoViews.viewerId))
      .leftJoin(userProfile, eq(userProfile.userId, videoViews.viewerId))
      .where(eq(videoViews.videoId, videoId))
      .orderBy(desc(videoViews.lastSeenAt));

    const duration = video.durationMs;
    const retention = new Array<number>(RETENTION_BUCKETS).fill(0);
    const named = new Map<string, NamedViewer>();
    let anonymous = 0;
    let watchThroughTotal = 0;
    let completedCount = 0;

    for (const row of rows) {
      if (duration > 0) {
        const reached = Math.min(1, row.maxPositionMs / duration);
        watchThroughTotal += reached;
        // Every bucket up to where they got to, so the graph is a retention
        // curve (viewers still watching at N%) rather than a histogram of
        // stopping points.
        const last = Math.min(RETENTION_BUCKETS, Math.ceil(reached * RETENTION_BUCKETS));
        for (let i = 0; i < last; i += 1) retention[i] += 1;
      }
      if (row.completed) completedCount += 1;

      if (!row.viewerId) {
        anonymous += 1;
        continue;
      }

      /**
       * One entry per person, not per row. A viewer who came back next week has
       * two rows, and listing them twice would read as two colleagues rather
       * than one interested one. Rows arrive newest-first, so the first is kept
       * and the rest only contribute their maxima.
       */
      const existing = named.get(row.viewerId);
      const resolvedName = row.displayName ?? row.name ?? 'Someone';
      if (existing) {
        existing.watchedMs = Math.max(existing.watchedMs, row.watchedMs);
        existing.maxPositionMs = Math.max(existing.maxPositionMs, row.maxPositionMs);
        existing.completed ||= row.completed;
      } else {
        named.set(row.viewerId, {
          userId: row.viewerId,
          name: resolvedName,
          initials: initialsOf(resolvedName),
          watchedMs: row.watchedMs,
          maxPositionMs: row.maxPositionMs,
          completed: row.completed,
          lastSeenAt: row.lastSeenAt.toISOString(),
        });
      }
    }

    return {
      viewCount: video.viewCount,
      uniqueViewCount: video.uniqueViewCount,
      averageWatchThrough: rows.length > 0 && duration > 0 ? watchThroughTotal / rows.length : null,
      completionRate: rows.length > 0 ? completedCount / rows.length : null,
      namedViewers: [...named.values()],
      anonymousViewers: anonymous,
      retention,
    };
  }
}
