import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { SessionUser } from '../auth/auth.service';
import type { VideoRow } from '../videos/video.response';
import { VideosService } from '../videos/videos.service';
import { resolveAccess, type AccessRole, type DenyReason } from './access-result';
import { VideoAccessService } from './video-access.service';
import { VideoPasswordService } from './video-password.service';

/** Where the guard leaves what it resolved, for the handler to pick up. */
export const VIDEO_ACCESS_KEY = 'noom:video-access';

export interface VideoAccessContext {
  video: VideoRow;
  role: AccessRole;
  viewer: SessionUser | null;
}

/**
 * The one place access to a video is decided (§9.4).
 *
 * Everything slug-addressed goes through this guard: the watch page, playback,
 * comments and view sessions. That is the point of a guard rather than a check
 * in each service — a new video-scoped route is a decision about *which* guard
 * to apply, which is visible in review, rather than a decision about whether to
 * remember an access check, which is not.
 *
 * It must be listed **after** `OptionalAuthGuard`, which is what puts `req.user`
 * there for it to read. With the order reversed every caller would look
 * anonymous, and the visible symptom would be owners locked out of their own
 * private videos rather than anything looking like a security hole.
 */
@Injectable()
export class VideoAccessGuard implements CanActivate {
  private readonly logger = new Logger(VideoAccessGuard.name);

  constructor(
    private readonly videos: VideosService,
    private readonly access: VideoAccessService,
    private readonly passwords: VideoPasswordService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const slug = (req.params as Record<string, string | undefined>).slug;

    if (!slug) {
      // A route wearing this guard with no `:slug` to resolve is a wiring
      // mistake, and one that would otherwise fail open on the next line.
      throw new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
    }

    const video = await this.videos.findBySlug(slug);
    const user = (Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined) ?? null;

    if (!video) {
      throw new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
    }

    const result = await resolveAccess(video, user, {
      findGrant: (videoId, userId) => this.access.findGrant(videoId, userId),
      hasPasswordToken: (row) => this.passwords.hasValidToken(req, row),
    });

    if (!result.allowed) {
      // §14.3: every denial is logged with the video and the reason, which is
      // the whole audit trail a project this size can justify.
      this.logger.warn(`Access denied to ${video.id} (${result.reason}) for ${user?.id ?? 'anon'}`);
      throw denialFor(result.reason);
    }

    const ctx: VideoAccessContext = { video, role: result.role, viewer: user };
    Reflect.set(req, VIDEO_ACCESS_KEY, ctx);
    return true;
  }
}

/**
 * Reasons become status codes here and nowhere else.
 *
 * `not_found` is 404 for three genuinely different situations — no such slug, a
 * private video, a restricted one you hold no grant for — and that sameness is
 * the feature. Anything more specific would confirm to a stranger that a slug
 * they guessed is real.
 */
function denialFor(reason: DenyReason): Error {
  switch (reason) {
    case 'auth_required':
      return new UnauthorizedException({
        error: 'auth_required',
        message: 'This video was shared with specific people. Sign in to watch it.',
      });
    case 'password_required':
      return new ForbiddenException({
        error: 'password_required',
        message: 'This video is password protected.',
      });
    case 'expired':
      return new GoneException({
        error: 'link_expired',
        message: 'This link has expired.',
      });
    case 'not_found':
    default:
      return new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
  }
}
