import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionUser } from '../auth.service';

const SUPPORT_READ_PATHS = [
  /^\/me$/,
  /^\/videos(?:\/[0-9a-f-]+(?:\/(?:analytics|transcript))?)?$/i,
  /^\/watch\/[^/]+(?:\/(?:playback|transcript))?$/,
];

export function enforceSupportReadOnly(req: Request, user: SessionUser | null): void {
  if (!user?.supportSession) return;
  if (
    (req.method === 'GET' || req.method === 'HEAD') &&
    SUPPORT_READ_PATHS.some((path) => path.test(req.path))
  ) {
    return;
  }
  throw new ForbiddenException({
    error: 'support_read_only',
    message: 'This support session is read-only.',
  });
}

export function supportMediaTtl(user: SessionUser | null, normalTtl: number): number {
  if (!user?.supportSession) return normalTtl;
  const remaining = Math.floor((user.supportSession.expiresAt.getTime() - Date.now()) / 1000);
  return Math.max(0, Math.min(normalTtl, remaining));
}
