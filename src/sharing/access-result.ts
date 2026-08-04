import type { VideoRow } from '../videos/video.response';

/**
 * What a caller is allowed to do with a video, and why they were turned away.
 *
 * Kept separate from the guard so the §9.4 truth table can be a pure function
 * with a spec that reads as a table — every visibility × auth-state × password
 * combination, which is the first thing §21 asks for.
 */

/** `owner` outranks both; `commenter` is `viewer` plus the right to post. */
export type AccessRole = 'owner' | 'commenter' | 'viewer';

export type DenyReason =
  /** Does not exist, is not playable, or is none of your business. Always 404. */
  | 'not_found'
  /** Restricted, and nobody is signed in. 401 → the sign-in page. */
  | 'auth_required'
  /** Password-protected and the cookie is missing or stale. 403. */
  | 'password_required'
  /** The owner set an expiry and it has passed. 410. */
  | 'expired';

export type AccessResult =
  { allowed: true; role: AccessRole } | { allowed: false; reason: DenyReason };

const ALLOW = (role: AccessRole): AccessResult => ({ allowed: true, role });
const DENY = (reason: DenyReason): AccessResult => ({ allowed: false, reason });

export interface AccessLookups {
  /** The claimed grant this signed-in user holds on this video, if any (§9.3). */
  findGrant(videoId: string, userId: string): Promise<{ role: 'viewer' | 'commenter' } | null>;
  /** Whether the request carries a valid `vpw_<id>` cookie for this version. */
  hasPasswordToken(video: VideoRow): boolean;
}

export interface AccessUser {
  id: string;
}

/**
 * The authoritative access algorithm (§9.4) — the single most security-sensitive
 * function in this codebase. Implemented once, used by every video-scoped route
 * through `VideoAccessGuard`.
 *
 * **One deliberate reordering from the plan's pseudocode**, and it is a
 * tightening rather than a change of outcome. The plan checks `expiresAt` before
 * the visibility switch, which means an expired `private` video answers
 * `expired` — a distinguishable response, and therefore a confirmation that the
 * slug exists, to a caller who is not allowed to know that. The plan's own note
 * two lines below says `private` and "no grant" must both be 404 precisely so
 * existence does not leak. Expiry is checked *after* those two denials here, so
 * every path that was 404 is still 404 and only a caller who would otherwise
 * have been let in learns that the link has expired.
 *
 * The owner is exempt from expiry, the password and their own visibility
 * setting: an expiry is something they set for other people, and locking them
 * out of their own library page is not a security property.
 */
export async function resolveAccess(
  video: VideoRow,
  user: AccessUser | null,
  lookups: AccessLookups,
  now: Date = new Date(),
): Promise<AccessResult> {
  /**
   * Not playable is indistinguishable from not there. A draft, a failed upload
   * and a soft-deleted row all have no bytes behind them, and saying which would
   * describe someone else's library to a stranger.
   */
  if (video.deletedAt || video.status !== 'ready') return DENY('not_found');

  if (user && user.id === video.ownerId) return ALLOW('owner');

  switch (video.visibility) {
    case 'private':
      // 404, never 403. A 403 confirms the video exists.
      return DENY('not_found');

    case 'restricted': {
      if (!user) return DENY('auth_required');
      const grant = await lookups.findGrant(video.id, user.id);
      if (!grant) return DENY('not_found');
      if (isExpired(video, now)) return DENY('expired');
      return ALLOW(grant.role);
    }

    case 'link':
      break;
  }

  if (isExpired(video, now)) return DENY('expired');

  if (video.passwordHash && !lookups.hasPasswordToken(video)) {
    return DENY('password_required');
  }

  /**
   * A `link` video is watched by whoever has the URL, and §10.2 lets any
   * signed-in viewer comment on one when `allowComments` is on — so the role is
   * `commenter` for a signed-in caller and `viewer` for an anonymous one. The
   * comment routes require a session of their own regardless; this only decides
   * whether a session is *enough*.
   */
  return ALLOW(user ? 'commenter' : 'viewer');
}

function isExpired(video: VideoRow, now: Date): boolean {
  return video.expiresAt !== null && video.expiresAt.getTime() <= now.getTime();
}
