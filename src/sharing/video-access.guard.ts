import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { SessionUser } from '../auth/auth.service';
import type { VideoRow } from '../videos/video.response';
import { VideosService } from '../videos/videos.service';
import { resolveAccess, type AccessRole } from './access-result';

export const VIDEO_ACCESS_KEY = 'noom:video-access';

export interface VideoAccessContext {
  video: VideoRow;
  role: AccessRole;
  viewer: SessionUser | null;
}

/** Resolves every slug-addressed playback, transcript, download, and view route. */
@Injectable()
export class VideoAccessGuard implements CanActivate {
  private readonly logger = new Logger(VideoAccessGuard.name);

  constructor(private readonly videos: VideosService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const slug = (req.params as Record<string, string | undefined>).slug;
    if (!slug) throw notFound();

    const video = await this.videos.findBySlug(slug);
    if (!video) throw notFound();

    const user = (Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined) ?? null;
    const result = resolveAccess(video, user);
    if (!result.allowed) {
      this.logger.warn(`Access denied to ${video.id} (${result.reason}) for ${user?.id ?? 'anon'}`);
      throw notFound();
    }

    const access: VideoAccessContext = { video, role: result.role, viewer: user };
    Reflect.set(req, VIDEO_ACCESS_KEY, access);
    return true;
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({ error: 'video_not_found', message: 'Recording not found.' });
}
