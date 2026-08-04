import { describe, expect, it, vi } from 'vitest';
import { videoRow } from '../../test/fixtures';
import { resolveAccess, type AccessLookups, type AccessResult } from './access-result';

/**
 * §9.4's truth table, and §21's first named requirement: every visibility ×
 * auth-state × password combination.
 *
 * These are the tests to break loudest. Every other spec in this repo describes
 * a feature; this one describes who can watch whose videos, and a change that
 * makes one of them pass differently is a change to that answer.
 */

const OWNER = { id: 'user_1' };
const STRANGER = { id: 'user_2' };
const INVITEE = { id: 'user_3' };

function lookups(over: Partial<AccessLookups> = {}): AccessLookups {
  return {
    findGrant: vi.fn().mockResolvedValue(null),
    hasPasswordToken: vi.fn().mockReturnValue(false),
    ...over,
  };
}

const denied = (result: AccessResult) => (result.allowed ? null : result.reason);
const role = (result: AccessResult) => (result.allowed ? result.role : null);

describe('resolveAccess', () => {
  describe('before visibility is even consulted', () => {
    it.each(['draft', 'uploading', 'processing', 'failed', 'deleted'] as const)(
      'denies a %s video as not_found, even to a stranger holding the link',
      async (status) => {
        const result = await resolveAccess(videoRow({ status }), STRANGER, lookups());
        expect(denied(result)).toBe('not_found');
      },
    );

    it('denies a soft-deleted video that still says ready', async () => {
      const video = videoRow({ status: 'ready', deletedAt: new Date() });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('not_found');
    });

    it('denies an unplayable video to its own owner too', async () => {
      // The owner sees drafts through `GET /videos/:id`, which is theirs; this
      // guard is the *watch* path, and there is nothing there to watch.
      const result = await resolveAccess(videoRow({ status: 'draft' }), OWNER, lookups());
      expect(denied(result)).toBe('not_found');
    });
  });

  describe('the owner', () => {
    it('is allowed on a private video', async () => {
      const video = videoRow({ visibility: 'private' });
      expect(role(await resolveAccess(video, OWNER, lookups()))).toBe('owner');
    });

    it('is allowed past an expiry they set for other people', async () => {
      const video = videoRow({ expiresAt: new Date('2020-01-01T00:00:00Z') });
      expect(role(await resolveAccess(video, OWNER, lookups()))).toBe('owner');
    });

    it('is allowed past their own password without the cookie', async () => {
      const video = videoRow({ passwordHash: '$argon2id$…' });
      expect(role(await resolveAccess(video, OWNER, lookups()))).toBe('owner');
    });
  });

  describe('private', () => {
    it('is not_found for a stranger — never forbidden, which would confirm it exists', async () => {
      const video = videoRow({ visibility: 'private' });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('not_found');
    });

    it('is not_found for an anonymous visitor, not auth_required', async () => {
      // `auth_required` would tell an unauthenticated prober that signing in
      // might help, which is a fact about a video they may not know exists.
      const video = videoRow({ visibility: 'private' });
      expect(denied(await resolveAccess(video, null, lookups()))).toBe('not_found');
    });
  });

  describe('restricted', () => {
    it('asks an anonymous visitor to sign in', async () => {
      const video = videoRow({ visibility: 'restricted' });
      expect(denied(await resolveAccess(video, null, lookups()))).toBe('auth_required');
    });

    it('is not_found for a signed-in user with no grant', async () => {
      const video = videoRow({ visibility: 'restricted' });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('not_found');
    });

    it('allows a claimed grant, at the role it carries', async () => {
      const video = videoRow({ visibility: 'restricted' });
      const found = lookups({ findGrant: vi.fn().mockResolvedValue({ role: 'viewer' }) });

      expect(role(await resolveAccess(video, INVITEE, found))).toBe('viewer');
    });

    it('looks the grant up by user id — never by email', async () => {
      const video = videoRow({ visibility: 'restricted' });
      const found = lookups({ findGrant: vi.fn().mockResolvedValue({ role: 'commenter' }) });

      await resolveAccess(video, INVITEE, found);

      // The whole 2026-08-01 amendment in one assertion: an unverified address
      // must never be the thing a grant resolves against.
      expect(found.findGrant).toHaveBeenCalledWith(video.id, INVITEE.id);
    });

    it('ignores the password — a grant is already a stronger statement', async () => {
      const video = videoRow({ visibility: 'restricted', passwordHash: '$argon2id$…' });
      const found = lookups({ findGrant: vi.fn().mockResolvedValue({ role: 'commenter' }) });

      expect(role(await resolveAccess(video, INVITEE, found))).toBe('commenter');
      expect(found.hasPasswordToken).not.toHaveBeenCalled();
    });
  });

  describe('link', () => {
    it('allows an anonymous visitor as a viewer', async () => {
      expect(role(await resolveAccess(videoRow(), null, lookups()))).toBe('viewer');
    });

    it('allows a signed-in visitor as a commenter', async () => {
      // Not a privilege escalation: §10.2 lets any signed-in user comment on a
      // link video, and posting still needs `allowComments` and a session.
      expect(role(await resolveAccess(videoRow(), STRANGER, lookups()))).toBe('commenter');
    });
  });

  describe('expiry', () => {
    it('denies a link video past its expiry', async () => {
      const video = videoRow({ expiresAt: new Date('2020-01-01T00:00:00Z') });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('expired');
    });

    it('allows one whose expiry is still ahead', async () => {
      const video = videoRow({ expiresAt: new Date('2999-01-01T00:00:00Z') });
      expect(role(await resolveAccess(video, STRANGER, lookups()))).toBe('commenter');
    });

    it('treats the exact expiry instant as expired', async () => {
      const at = new Date('2026-08-04T12:00:00Z');
      const video = videoRow({ expiresAt: at });
      expect(denied(await resolveAccess(video, STRANGER, lookups(), at))).toBe('expired');
    });

    /**
     * The one deliberate reordering from the plan's pseudocode. Checking expiry
     * first — as §9.4 literally writes it — makes an expired private video
     * answer `expired` while a live one answers `not_found`, and the difference
     * confirms the slug is real to someone who is not allowed to know that.
     */
    it('does not leak the existence of a private video through its expiry', async () => {
      const video = videoRow({
        visibility: 'private',
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('not_found');
    });

    it('does not leak a restricted video to someone with no grant', async () => {
      const video = videoRow({
        visibility: 'restricted',
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('not_found');
    });

    it('does tell someone who does hold a grant that the link expired', async () => {
      const video = videoRow({
        visibility: 'restricted',
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      });
      const found = lookups({ findGrant: vi.fn().mockResolvedValue({ role: 'commenter' }) });

      expect(denied(await resolveAccess(video, INVITEE, found))).toBe('expired');
    });
  });

  describe('password', () => {
    it('demands the password when no cookie is presented', async () => {
      const video = videoRow({ passwordHash: '$argon2id$…' });
      expect(denied(await resolveAccess(video, null, lookups()))).toBe('password_required');
    });

    it('allows once the cookie verifies', async () => {
      const video = videoRow({ passwordHash: '$argon2id$…' });
      const withToken = lookups({ hasPasswordToken: vi.fn().mockReturnValue(true) });

      expect(role(await resolveAccess(video, null, withToken))).toBe('viewer');
    });

    it('demands it of a signed-in stranger too — a session is not a password', async () => {
      const video = videoRow({ passwordHash: '$argon2id$…' });
      expect(denied(await resolveAccess(video, STRANGER, lookups()))).toBe('password_required');
    });

    it('is checked after expiry, so an expired link never offers a password box', async () => {
      const video = videoRow({
        passwordHash: '$argon2id$…',
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      });
      expect(denied(await resolveAccess(video, null, lookups()))).toBe('expired');
    });
  });
});
