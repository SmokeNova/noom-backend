import { beforeEach, describe, expect, it } from 'vitest';
import { fakeDatabase, payloadOf, queryResult, type FakeDatabase } from '../../test/fake-db';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import type { TranscriptionProvider } from '../ai/ai.port';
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
    avatarUrl: null,
    role: null,
    workspaceName: null,
    defaultVisibility: 'private',
    transcriptsEnabled: true,
    onboardingCompletedAt: null,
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

  beforeEach(() => {
    fake = fakeDatabase();
    service = new UsersService(fake.db, aiProvider(true));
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
          workspaceName: null,
          defaultVisibility: 'private',
          transcriptsEnabled: true,
        },
        onboarding: { completed: false, completedAt: null },
        usage: {
          videoCount: 3,
          maxVideos: QUOTAS.maxVideosPerUser,
          maxVideoDurationSec: QUOTAS.maxVideoDurationSec,
          storageBytes: 1024,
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
      service = new UsersService(fake.db, aiProvider(false));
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
      workspaceName: "Maya's workspace",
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
        workspaceName: "Maya's workspace",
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

      expect(payloadOf(builder, 'set')).toMatchObject({ role: null, workspaceName: null });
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
});
