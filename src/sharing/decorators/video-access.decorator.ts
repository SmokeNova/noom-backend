import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { VIDEO_ACCESS_KEY, type VideoAccessContext } from '../video-access.guard';

/**
 * `@VideoAccess() access: VideoAccessContext` — the row and the role
 * `VideoAccessGuard` already resolved.
 *
 * Handlers take this instead of re-reading the video, which is not only a saved
 * query: a second lookup is a second chance for the row a handler acts on to
 * differ from the row access was granted against.
 *
 * Only valid behind the guard. Without it this is `undefined` while the type
 * says otherwise — the same contract `@CurrentUser()` has with `AuthGuard`.
 */
export const VideoAccess = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return Reflect.get(req, VIDEO_ACCESS_KEY) as VideoAccessContext | undefined;
});
