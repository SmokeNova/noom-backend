import { beforeEach, describe, expect, it } from 'vitest';
import { fakeDatabase, payloadOf, queryResult, type FakeDatabase } from '../../test/fake-db';
import { ensureUserProfile, loadUserProfile, type UserProfileRow } from './user-profile.repository';

const profile = (overrides: Partial<UserProfileRow> = {}): UserProfileRow =>
  ({
    userId: 'user_1',
    displayName: 'Maya Kern',
    avatarKey: null,
    avatarBytes: 0,
    role: null,
    transcriptCount: 0,
    defaultVisibility: 'private',
    transcriptsEnabled: true,
    onboardingCompletedAt: null,
    videoCount: 0,
    storageBytes: 0,
    createdAt: new Date('2026-08-02T00:00:00Z'),
    ...overrides,
  }) satisfies UserProfileRow;

describe('user profile repository', () => {
  let fake: FakeDatabase;

  beforeEach(() => {
    fake = fakeDatabase();
  });

  describe('loadUserProfile', () => {
    it('reads the existing row without writing anything', async () => {
      const existing = profile();
      fake.select.mockReturnValueOnce(queryResult([existing]));

      await expect(loadUserProfile(fake.db, 'user_1', 'Maya Kern')).resolves.toEqual(existing);
      expect(fake.insert).not.toHaveBeenCalled();
    });

    /**
     * The hook that normally creates this row runs after the `user` insert has
     * committed, so a crash in between leaves a user with no profile. Healing
     * on read is what keeps that from being an account that can sign in and
     * then 500 on every request.
     */
    it('creates the row when the sign-up hook did not', async () => {
      const created = profile();
      fake.select.mockReturnValueOnce(queryResult([]));
      fake.insert.mockReturnValueOnce(queryResult([created]));

      await expect(loadUserProfile(fake.db, 'user_1', 'Maya Kern')).resolves.toEqual(created);
      expect(fake.insert).toHaveBeenCalledOnce();
    });
  });

  describe('ensureUserProfile', () => {
    /**
     * Two requests for a profile-less user can arrive together. The insert is
     * `ON CONFLICT DO NOTHING`, so the loser gets no row from `returning()` and
     * has to read the winner's — the alternative is a unique-violation 500 on a
     * request that did nothing wrong.
     */
    it('falls back to a read when a concurrent insert won the race', async () => {
      const winner = profile();
      fake.insert.mockReturnValueOnce(queryResult([]));
      fake.select.mockReturnValueOnce(queryResult([winner]));

      await expect(ensureUserProfile(fake.db, 'user_1', 'Maya Kern')).resolves.toEqual(winner);
    });

    it('throws when the row is neither created nor readable', async () => {
      fake.insert.mockReturnValueOnce(queryResult([]));
      fake.select.mockReturnValueOnce(queryResult([]));

      await expect(ensureUserProfile(fake.db, 'user_1', 'Maya Kern')).rejects.toThrow(/user_1/);
    });

    /**
     * `display_name` is varchar(80) and Better Auth puts no ceiling on `name`,
     * so an oversized sign-up name would otherwise fail the insert inside a
     * hook whose errors are swallowed — a profile that silently never appears.
     */
    it('truncates a display name to the column width', async () => {
      const builder = queryResult([profile()]);
      fake.insert.mockReturnValueOnce(builder);

      await ensureUserProfile(fake.db, 'user_1', 'x'.repeat(200));

      expect(payloadOf(builder, 'values')).toEqual({
        userId: 'user_1',
        displayName: 'x'.repeat(80),
      });
    });

    it('stores no display name when the account has none', async () => {
      const builder = queryResult([profile({ displayName: null })]);
      fake.insert.mockReturnValueOnce(builder);

      await ensureUserProfile(fake.db, 'user_1', null);

      expect(payloadOf(builder, 'values')).toEqual({ userId: 'user_1', displayName: null });
    });
  });
});
