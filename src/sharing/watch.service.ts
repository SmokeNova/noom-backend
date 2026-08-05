import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import { AVATAR } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { user as userTable, userProfile } from '../db/schema';
import { PLAYBACK_URL_TTL_SEC, STORAGE_PROVIDER } from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import type { VideoRow } from '../videos/video.response';
import { VideosService } from '../videos/videos.service';
import { toWatchResponse, type WatchResponse } from './watch.response';
import { VideoPasswordService } from './video-password.service';
import type { VideoAccessContext } from './video-access.guard';

/**
 * The viewer's read of a video, and the password gate in front of it.
 *
 * Every method here except `submitPassword` runs **after**
 * `VideoAccessGuard` has already said yes — which is why none of them takes a
 * user or re-derives a permission. `submitPassword` is the exception by
 * necessity: it is how someone who is currently denied stops being denied, so
 * it does its own narrow lookup and grants nothing beyond the cookie.
 */
@Injectable()
export class WatchService {
  private readonly logger = new Logger(WatchService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly videos: VideosService,
    private readonly passwords: VideoPasswordService,
  ) {}

  async get(access: VideoAccessContext): Promise<WatchResponse> {
    const { video, role } = access;

    const [owner, playbackUrl, thumbnailUrl] = await Promise.all([
      this.ownerOf(video.ownerId),
      this.videos.signPlayback(video),
      video.thumbnailKey
        ? this.storage.signGetUrl(video.thumbnailKey, PLAYBACK_URL_TTL_SEC)
        : Promise.resolve(null),
    ]);

    return toWatchResponse(video, owner, role, { playbackUrl, thumbnailUrl });
  }

  /**
   * A fresh playback URL for a page that has been open longer than one lasts
   * (§8.3 — six hours, one for `restricted`).
   *
   * Separate from `get` so the player can renew without re-rendering the page,
   * and cheap enough to be worth it: this is a signature, not a query.
   */
  async playback(access: VideoAccessContext): Promise<{ url: string; expiresInSec: number }> {
    const url = await this.videos.signPlayback(access.video);
    if (!url) {
      throw new NotFoundException({
        error: 'not_playable',
        message: 'This recording has no playable file.',
      });
    }
    return { url, expiresInSec: PLAYBACK_URL_TTL_SEC };
  }

  /**
   * A URL that downloads the recording as a file (§10.3's `allowDownload`).
   *
   * A second route rather than the page reusing `playbackUrl`, because
   * `<a download>` is ignored cross-origin: the browser followed the link and
   * the viewer ended up on the storage host watching their video, with the
   * bucket in the address bar. The disposition has to be signed into the
   * response, which only this side can do.
   *
   * `allowDownload` is re-checked here even though `VideoAccessGuard` already
   * ran, and that is not redundant — the guard answers "may this person see this
   * video", which is a different question from "did the owner allow copies".
   * The owner is exempt: it is their recording, and hiding it from them would
   * mean a switch that locks its own author out.
   */
  async download(access: VideoAccessContext): Promise<{ url: string; expiresInSec: number }> {
    const { video, role } = access;

    if (!video.allowDownload && role !== 'owner') {
      throw new ForbiddenException({
        error: 'download_not_allowed',
        message: 'The owner turned downloads off for this recording.',
      });
    }

    const url = await this.videos.signDownload(video);
    if (!url) {
      throw new NotFoundException({
        error: 'not_playable',
        message: 'This recording has no downloadable file.',
      });
    }

    return { url, expiresInSec: PLAYBACK_URL_TTL_SEC };
  }

  /**
   * Trades a correct password for a 24-hour cookie (§9.4).
   *
   * Three refusals collapse into the same 404 on purpose — no such slug, not
   * playable, and "this video has no password" all describe a video the caller
   * should not learn anything about. Only a genuinely wrong password answers
   * 401, and it says nothing about how wrong.
   *
   * The endpoint is rate limited to 5 attempts per 15 minutes per IP **and
   * video** (§14.2). Per video and not just per IP: an office behind one address
   * should not lock each other out, and an attacker with a list of slugs should
   * not get a fresh budget by switching targets.
   */
  async submitPassword(slug: string, password: string, res: Response): Promise<{ ok: true }> {
    const video = await this.videos.findBySlug(slug);

    if (!video || video.deletedAt || video.status !== 'ready' || !video.passwordHash) {
      throw new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
    }

    if (!(await this.passwords.verify(video, password))) {
      this.logger.warn(`Wrong password for video ${video.id}`);
      throw new UnauthorizedException({
        error: 'wrong_password',
        message: "That password doesn't match.",
      });
    }

    this.passwords.grantCookie(res, video);
    return { ok: true };
  }

  /** The row a slug points at, for the two routes that run before the guard. */
  async requirePlayable(slug: string): Promise<VideoRow> {
    const video = await this.videos.findBySlug(slug);
    if (!video || video.deletedAt || video.status !== 'ready') {
      throw new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
    }
    return video;
  }

  /**
   * The owner's display name, preferring what they set in onboarding over the
   * name on the account. A `LEFT JOIN` rather than two reads, and a fallback
   * rather than a failure: the profile row is recreated on read (§5.2), so its
   * absence is a race, not a broken video.
   */
  private async ownerOf(ownerId: string): Promise<{ name: string; avatarUrl: string | null }> {
    const [row] = await this.db
      .select({
        name: userTable.name,
        displayName: userProfile.displayName,
        avatarKey: userProfile.avatarKey,
      })
      .from(userTable)
      .leftJoin(userProfile, eq(userProfile.userId, userTable.id))
      .where(eq(userTable.id, ownerId))
      .limit(1);

    /**
     * The avatar is signed here rather than joined as a URL for the same reason
     * `/me` does it: the column holds a key, and a presigned GET expires. A
     * signature that cannot be produced degrades to initials — a missing picture
     * must not fail a watch page.
     */
    const avatarUrl = row?.avatarKey
      ? await this.storage.signGetUrl(row.avatarKey, AVATAR.getUrlTtlSec).catch(() => null)
      : null;

    return { name: row?.displayName ?? row?.name ?? 'Someone', avatarUrl };
  }
}
