import type { VideoRow } from '../videos/video.response';

/** Owner access and anonymous/signed-in viewer access are the whole public model. */
export type AccessRole = 'owner' | 'viewer';

export type AccessResult =
  { allowed: true; role: AccessRole } | { allowed: false; reason: 'not_found' };

export interface AccessUser {
  id: string;
}

/**
 * The complete sharing policy: owners may always open their recording, a link
 * recording may be opened by anyone holding its unlisted slug, and a private
 * recording is indistinguishable from a missing one to everybody else.
 */
export function resolveAccess(video: VideoRow, user: AccessUser | null): AccessResult {
  if (video.deletedAt || video.status !== 'ready') {
    return { allowed: false, reason: 'not_found' };
  }
  if (user?.id === video.ownerId) return { allowed: true, role: 'owner' };
  if (video.visibility === 'private') return { allowed: false, reason: 'not_found' };
  return { allowed: true, role: 'viewer' };
}
