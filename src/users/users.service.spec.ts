import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, payloadOf, queryResult, type FakeDatabase } from '../../test/fake-db';
import type { SessionUser } from '../auth/auth.service';
import { AVATAR, QUOTAS } from '../common/constants/quotas';
import type { TranscriptionProvider } from '../ai/ai.port';
import type { StorageProvider } from '../storage/storage.port';
import type { StorageGovernorService } from '../governor/storage-governor.service';
import type { UserProfileRow } from './user-profile.repository';
import { UsersService } from './users.service';

const user: SessionUser = {
  id: 'user_1',
  email: 'maya@example.com',
  name: 'Maya Kern',
  image: null,
  emailVerified: false,
};

const profile = (overrides: Partial<UserProfileRow> = {}): UserProfileRow =>
  ({
    userId: 'user_1',
    displayName: 'Maya Kern',
    avatarKey: null,
    avatarBytes: 0,
    role: null,
    defaultVisibility: 'private',
    transcriptsEnabled: true,
    onboardingCompletedAt: null,
    transcriptCount: 0,
    videoCount: 3,
    storageBytes: 1024,
    createdAt: new Date('2026-08-02T00:00:00Z'),
    ...overrides,
  }) satisfies UserProfileRow;

/**
 * `/me` reports whether the deployment has an AI provider at all, so the fake
 * only has to answer that one question — the port's other members are never
 * reached from here.
 */
const aiProvider = (enabled: boolean): TranscriptionProvider =>
  ({ enabled, model: 'test-model' }) as TranscriptionProvider;

describe('UsersService', () => {
  let fake: FakeDatabase;
  let service: UsersService;
  let storage: {
    signPutUrl: ReturnType<typeof vi.fn>;
    signGetUrl: ReturnType<typeof vi.fn>;
    head: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let governor: {
    recordAddition: ReturnType<typeof vi.fn>;
    recordDeletion: ReturnType<typeof vi.fn>;
  };

  const build = (aiEnabled = true) =>
    new UsersService(
      fake.db,
      aiProvider(aiEnabled),
      storage as unknown as StorageProvider,
      governor as unknown as StorageGovernorService,
    );

  beforeEach(() => {
    fake = fakeDatabase();
    storage = {
      signPutUrl: vi.fn().mockResolvedValue('https://signed/put'),
      signGetUrl: vi.fn().mockResolvedValue('https://signed/get'),
      head: vi.fn().mockResolvedValue({ sizeBytes: 40_000, contentType: 'image/jpeg' }),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    governor = {
      recordAddition: vi.fn().mockResolvedValue(undefined),
      recordDeletion: vi.fn().mockResolvedValue(undefined),
    };
    service = build();
  });

  /** Profile read, then the `app_state` read — `getMe` issues them in parallel. */
  const seedGetMe = (row: UserProfileRow, uploadsEnabled = true) => {
    fake.select.mockReturnValueOnce(queryResult([row]));
    fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled }]));
  };

  describe('getMe', () => {
    it('answers with the session user, the profile and the quota budget', async () => {
      seedGetMe(profile());

      await expect(service.getMe(user)).resolves.toEqual({
        user: {
          id: 'user_1',
          email: 'maya@example.com',
          name: 'Maya Kern',
          image: null,
          emailVerified: false,
        },
        profile: {
          displayName: 'Maya Kern',
          avatarUrl: null,
          role: null,
          defaultVisibility: 'private',
          transcriptsEnabled: true,
        },
        onboarding: { completed: false, completedAt: null },
        usage: {
          videoCount: 3,
          maxVideos: QUOTAS.maxVideosPerUser,
          maxVideoDurationSec: QUOTAS.maxVideoDurationSec,
          storageBytes: 1024,
          transcriptCount: 0,
          maxTranscripts: QUOTAS.maxTranscriptsPerUser,
        },
        uploadsEnabled: true,
        aiEnabled: true,
      });
    });

    /**
     * The flag that decides whether the web app renders the AI surface at all.
     * A deployment with no `GENAI_API_KEY` is a supported configuration, not a
     * broken one — so it has to be reportable rather than discovered by a 503.
     */
    it('reports AI as unavailable when no provider is configured', async () => {
      service = build(false);
      seedGetMe(profile());

      await expect(service.getMe(user)).resolves.toMatchObject({ aiEnabled: false });
    });

    /**
     * The one field the web app routes on: a stamped date means the user has
     * been through onboarding and must not be sent back through it.
     */
    it('reports onboarding as complete once the row carries a date', async () => {
      seedGetMe(profile({ onboardingCompletedAt: new Date('2026-08-02T10:00:00Z') }));

      const me = await service.getMe(user);

      expect(me.onboarding).toEqual({
        completed: true,
        completedAt: '2026-08-02T10:00:00.000Z',
      });
    });

    it('passes the upload kill switch through', async () => {
      seedGetMe(profile(), false);

      await expect(service.getMe(user)).resolves.toMatchObject({ uploadsEnabled: false });
    });

    /**
     * A missing `app_state` row is a broken migration, not a full disk.
     * Reporting `false` would disable recording for everyone on the strength of
     * a bookkeeping gap, and the gate that actually admits bytes reads the row
     * itself under `FOR UPDATE`.
     */
    it('reports uploads as enabled when the ledger row is missing', async () => {
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.select.mockReturnValueOnce(queryResult([]));

      await expect(service.getMe(user)).resolves.toMatchObject({ uploadsEnabled: true });
    });
  });

  describe('completeOnboarding', () => {
    const input = {
      displayName: 'Maya K.',
      role: 'Engineer',
      defaultVisibility: 'link',
      transcriptsEnabled: true,
    } as const;

    it('stores the answers and stamps the completion date', async () => {
      const builder = queryResult([profile({ onboardingCompletedAt: new Date() })]);
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.completeOnboarding(user, { ...input });

      expect(payloadOf(builder, 'set')).toMatchObject({
        displayName: 'Maya K.',
        role: 'Engineer',
        defaultVisibility: 'link',
      });
      expect(payloadOf(builder, 'set')?.onboardingCompletedAt).toBeInstanceOf(Date);
    });

    /**
     * Re-running the flow (the web app allows navigating straight back to
     * `/onboarding/profile`) updates the answers but must not rewrite the date,
     * so it keeps meaning "when this account first got through".
     */
    it('keeps the original date when onboarding is run again', async () => {
      const first = new Date('2026-07-01T09:00:00Z');
      const builder = queryResult([profile({ onboardingCompletedAt: first })]);
      fake.select.mockReturnValueOnce(queryResult([profile({ onboardingCompletedAt: first })]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.completeOnboarding(user, { ...input });

      expect(payloadOf(builder, 'set')?.onboardingCompletedAt).toBe(first);
    });

    it('clears an answer that was left blank rather than keeping the old one', async () => {
      const builder = queryResult([profile()]);
      fake.select.mockReturnValueOnce(queryResult([profile({ role: 'Founder' })]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.completeOnboarding(user, {
        displayName: 'Maya K.',
        defaultVisibility: 'private',
        transcriptsEnabled: true,
      });

      expect(payloadOf(builder, 'set')).toMatchObject({ role: null });
    });
  });

  describe('updatePreferences', () => {
    /**
     * A partial write, and the reason it has to be one: the Settings page has
     * two independent controls on the same row, so a save that sent the whole
     * profile would let toggling transcripts revert a default visibility the
     * user changed in another tab.
     */
    it('writes only the fields that were sent', async () => {
      const builder = queryResult([profile({ transcriptsEnabled: false })]);
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      const me = await service.updatePreferences(user, { transcriptsEnabled: false });

      expect(payloadOf(builder, 'set')).toEqual({ transcriptsEnabled: false });
      expect(me.profile.transcriptsEnabled).toBe(false);
    });
  });

  describe('avatars', () => {
    const KEY = 'avatars/user_1/7a3f2c8e-0000-4000-8000-000000000001.jpg';
    const OTHER_KEY = 'avatars/user_2/7a3f2c8e-0000-4000-8000-000000000002.jpg';

    /** The commit path: profile read, the update, then `app_state`. */
    const seedCommit = (existing: UserProfileRow, updated = existing) => {
      fake.select.mockReturnValueOnce(queryResult([existing]));
      fake.update.mockReturnValueOnce(queryResult([updated]));
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));
    };

    it('signs the PUT to the exact declared length, so the ceiling is the bucket’s', async () => {
      const result = await service.avatarUploadUrl(user, {
        contentType: 'image/jpeg',
        sizeBytes: 51_200,
      });

      expect(storage.signPutUrl).toHaveBeenCalledWith(
        expect.stringMatching(/^avatars\/user_1\/[0-9a-f-]{36}\.jpg$/),
        'image/jpeg',
        AVATAR.putUrlTtlSec,
        51_200,
      );
      expect(result.key).toBe(storage.signPutUrl.mock.calls[0][0]);
      expect(result.maxBytes).toBe(AVATAR.maxBytes);
    });

    /**
     * The one that matters. The commit call takes a key back from the client, so
     * without the ownership check a caller could name **any** object in the
     * bucket — someone else's recording — and `/me` would hand them a presigned
     * GET on it.
     */
    it('refuses a key that is not under this user’s own prefix', async () => {
      await expect(service.commitAvatar(user, OTHER_KEY)).rejects.toMatchObject({
        response: { error: 'invalid_avatar_key' },
      });
      expect(fake.update).not.toHaveBeenCalled();
    });

    it('refuses a key outside the avatar prefix entirely', async () => {
      await expect(
        service.commitAvatar(user, 'videos/7a3f2c8e-0000-4000-8000-000000000001/source.mp4'),
      ).rejects.toMatchObject({ response: { error: 'invalid_avatar_key' } });
    });

    it('refuses to adopt an object that never arrived', async () => {
      storage.head.mockResolvedValueOnce(null);

      await expect(service.commitAvatar(user, KEY)).rejects.toMatchObject({
        response: { error: 'avatar_not_uploaded' },
      });
    });

    /**
     * The declared size is signed into the PUT and B2 enforces it, so this is
     * the backstop for a provider that does not — the same reason the part-count
     * ceiling survives alongside the signed `Content-Length` (§2.6.3).
     */
    it('deletes and refuses an object that came back over the ceiling', async () => {
      storage.head.mockResolvedValueOnce({ sizeBytes: AVATAR.maxBytes + 1 });

      await expect(service.commitAvatar(user, KEY)).rejects.toMatchObject({
        response: { error: 'avatar_too_large' },
      });
      expect(storage.delete).toHaveBeenCalledWith(KEY);
      expect(governor.recordAddition).not.toHaveBeenCalled();
    });

    it('writes the verified size, never the declared one', async () => {
      storage.head.mockResolvedValueOnce({ sizeBytes: 12_345 });
      const builder = queryResult([profile({ avatarKey: KEY, avatarBytes: 12_345 })]);
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.commitAvatar(user, KEY);

      expect(payloadOf(builder, 'set')).toEqual({ avatarKey: KEY, avatarBytes: 12_345 });
      expect(governor.recordAddition).toHaveBeenCalledWith(12_345);
    });

    /** One picture per user is a property of the bucket, not just of the row. */
    it('deletes the picture it replaces and credits its bytes back', async () => {
      const previous = 'avatars/user_1/7a3f2c8e-0000-4000-8000-0000000000ff.png';
      seedCommit(profile({ avatarKey: previous, avatarBytes: 9_000 }));

      await service.commitAvatar(user, KEY);

      expect(storage.delete).toHaveBeenCalledWith(previous);
      expect(governor.recordDeletion).toHaveBeenCalledWith(9_000);
    });

    /**
     * A failed delete must not fail the request: the row already says this is
     * not the account's picture any more, so an error here would report a
     * failure for a change that happened. The ledger is left over-counting,
     * which is the direction the reconcile corrects.
     */
    it('survives a failed delete of the previous object without crediting bytes', async () => {
      storage.delete.mockRejectedValueOnce(new Error('bucket down'));
      seedCommit(profile({ avatarKey: 'avatars/user_1/7a3f2c8e-0000-4000-8000-0000000000ff.png' }));

      await expect(service.commitAvatar(user, KEY)).resolves.toBeDefined();
      expect(governor.recordDeletion).not.toHaveBeenCalled();
    });

    it('answers /me with a freshly signed URL rather than anything stored', async () => {
      seedGetMe(profile({ avatarKey: KEY, avatarBytes: 40_000 }));

      const me = await service.getMe(user);

      expect(storage.signGetUrl).toHaveBeenCalledWith(KEY, AVATAR.getUrlTtlSec);
      expect(me.profile.avatarUrl).toBe('https://signed/get');
    });

    /** A picture that cannot be signed is a missing picture, not a failed /me. */
    it('degrades to no picture when signing fails', async () => {
      storage.signGetUrl.mockRejectedValueOnce(new Error('no credentials'));
      seedGetMe(profile({ avatarKey: KEY }));

      await expect(service.getMe(user)).resolves.toMatchObject({
        profile: expect.objectContaining({ avatarUrl: null }),
      });
    });

    it('clears the row and the object on removal', async () => {
      const builder = queryResult([profile()]);
      fake.select.mockReturnValueOnce(queryResult([profile({ avatarKey: KEY, avatarBytes: 700 })]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.removeAvatar(user);

      expect(payloadOf(builder, 'set')).toEqual({ avatarKey: null, avatarBytes: 0 });
      expect(storage.delete).toHaveBeenCalledWith(KEY);
      expect(governor.recordDeletion).toHaveBeenCalledWith(700);
    });

    it('is a no-op for an account that has no picture', async () => {
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      await service.removeAvatar(user);

      expect(fake.update).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile', () => {
    it('writes only the display name', async () => {
      const builder = queryResult([profile({ displayName: 'Maya K.' })]);
      fake.select.mockReturnValueOnce(queryResult([profile()]));
      fake.update.mockReturnValueOnce(builder);
      fake.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));

      const me = await service.updateProfile(user, { displayName: 'Maya K.' });

      expect(payloadOf(builder, 'set')).toEqual({ displayName: 'Maya K.' });
      expect(me.profile.displayName).toBe('Maya K.');
    });
  });
});
