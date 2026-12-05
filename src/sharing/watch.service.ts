import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { supportMediaTtl } from '../auth/support/support-session';
import { AVATAR } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { user as userTable, userProfile } from '../db/schema';
import { PLAYBACK_URL_TTL_SEC, STORAGE_PROVIDER } from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import { VideosService } from '../videos/videos.service';
import type { VideoAccessContext } from './video-access.guard';
import { toWatchResponse, type WatchResponse } from './watch.response';

@Injectable()
export class WatchService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly videos: VideosService,
  ) {}

  async get(access: VideoAccessContext): Promise<WatchResponse> {
    const { video, viewer } = access;
    const ttl = supportMediaTtl(viewer, PLAYBACK_URL_TTL_SEC);
    const [owner, playbackUrl, thumbnailUrl] = await Promise.all([
      this.ownerOf(video.ownerId, supportMediaTtl(viewer, AVATAR.getUrlTtlSec)),
      this.videos.signPlayback(video, ttl),
      video.thumbnailKey && ttl
        ? this.storage.signGetUrl(video.thumbnailKey, ttl)
        : Promise.resolve(null),
    ]);
    return toWatchResponse(video, owner, { playbackUrl, thumbnailUrl });
  }

  async playback(access: VideoAccessContext): Promise<{ url: string; expiresInSec: number }> {
    const expiresInSec = supportMediaTtl(access.viewer, PLAYBACK_URL_TTL_SEC);
    const url = await this.videos.signPlayback(access.video, expiresInSec);
    if (!url) {
      throw new NotFoundException({
        error: 'not_playable',
        message: 'This recording has no playable file.',
      });
    }
    return { url, expiresInSec };
  }

  async download(access: VideoAccessContext): Promise<{ url: string; expiresInSec: number }> {
    if (!access.video.allowDownload && access.role !== 'owner') {
      throw new ForbiddenException({
        error: 'download_not_allowed',
        message: 'The owner turned downloads off for this recording.',
      });
    }
    const url = await this.videos.signDownload(access.video);
    if (!url) {
      throw new NotFoundException({
        error: 'not_playable',
        message: 'This recording has no downloadable file.',
      });
    }
    return { url, expiresInSec: PLAYBACK_URL_TTL_SEC };
  }

  private async ownerOf(
    ownerId: string,
    ttl: number,
  ): Promise<{ name: string; avatarUrl: string | null }> {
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

    const avatarUrl =
      row?.avatarKey && ttl
        ? await this.storage.signGetUrl(row.avatarKey, ttl).catch(() => null)
        : null;
    return { name: row?.displayName ?? row?.name ?? 'Someone', avatarUrl };
  }
}
