import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, queryResult, type FakeDatabase } from '../../test/fake-db';
import type { StorageGovernorService } from '../governor/storage-governor.service';
import type { StorageProvider, StoredObjectVersion } from '../storage/storage.port';
import { StorageSweeperJob } from './storage-sweeper.job';

const HOUR = 60 * 60 * 1000;
const KEY = 'avatars/user_1/7a3f2c8e-0000-4000-8000-000000000001.jpg';
const ORPHAN = 'avatars/user_1/7a3f2c8e-0000-4000-8000-0000000000ff.jpg';

const object = (key: string, ageHours: number): StoredObjectVersion => ({
  key,
  versionId: 'v1',
  deleteMarker: false,
  sizeBytes: 40_000,
  lastModified: new Date(Date.now() - ageHours * HOUR),
});

/**
 * The orphan hunt is the only sweep that starts from the **bucket** rather than
 * from the database, and it is the only one that can delete an object no row
 * mentions — so the conditions under which it declines to act are the part worth
 * pinning. Everything it wrongly deletes is somebody's profile picture.
 */
describe('StorageSweeperJob — orphaned avatars', () => {
  let fake: FakeDatabase;
  let storage: { listVersions: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  let job: StorageSweeperJob;

  /**
   * `sweep()` runs four phases in order and the first three read nothing here:
   * no expired reservations, then two empty selects. The avatar phase is the
   * fourth, so its `select` is the third one queued.
   */
  const runSweep = async (objects: StoredObjectVersion[], claimedKeys: string[]) => {
    storage.listVersions.mockResolvedValueOnce(objects);
    fake.select.mockReturnValueOnce(queryResult([])); // abandoned uploads
    fake.select.mockReturnValueOnce(queryResult([])); // deleted videos to purge
    fake.select.mockReturnValueOnce(queryResult(claimedKeys.map((key) => ({ key }))));
    await job.sweep();
  };

  beforeEach(() => {
    fake = fakeDatabase();
    storage = {
      listVersions: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const governor = {
      findExpiredReservations: vi.fn().mockResolvedValue([]),
      release: vi.fn(),
      recordDeletion: vi.fn(),
    } as unknown as StorageGovernorService;

    job = new StorageSweeperJob(fake.db, storage as unknown as StorageProvider, governor, {
      finishDeletion: vi.fn().mockResolvedValue(true),
    } as never);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  it('deletes an object old enough that no profile claims it', async () => {
    await runSweep([object(ORPHAN, 30)], [KEY]);

    expect(storage.delete).toHaveBeenCalledExactlyOnceWith(ORPHAN);
  });

  it('also clears hidden avatar versions and delete markers', async () => {
    await runSweep(
      [
        object(ORPHAN, 30),
        { ...object(ORPHAN, 31), versionId: 'marker', deleteMarker: true, sizeBytes: 0 },
      ],
      [],
    );

    expect(storage.delete).toHaveBeenCalledExactlyOnceWith(ORPHAN);
  });

  it('never touches an object a profile row points at', async () => {
    await runSweep([object(KEY, 30 * 24)], [KEY]);

    expect(storage.delete).not.toHaveBeenCalled();
  });

  /**
   * The one that would be destructive. A listing taken while somebody is
   * mid-upload sees an object no row claims *yet* — the commit call has not run.
   * Without the age check this job would delete it out from under them.
   */
  it('leaves a recent unclaimed object alone, because it may be mid-upload', async () => {
    await runSweep([object(ORPHAN, 1)], []);

    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('leaves an object it cannot date alone', async () => {
    await runSweep(
      [{ key: ORPHAN, versionId: 'v1', deleteMarker: false, sizeBytes: 1, lastModified: null }],
      [],
    );

    expect(storage.delete).not.toHaveBeenCalled();
  });

  /** One failure must not stop the sweep — the next object is still billed. */
  it('carries on past a failed delete', async () => {
    const second = 'avatars/user_2/7a3f2c8e-0000-4000-8000-0000000000ee.png';
    storage.delete.mockRejectedValueOnce(new Error('bucket down'));

    await runSweep([object(ORPHAN, 48), object(second, 48)], []);

    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('does not list the bucket when there is nothing under the prefix', async () => {
    await runSweep([], []);

    expect(storage.listVersions).toHaveBeenCalledWith('avatars/');
    expect(fake.select).toHaveBeenCalledTimes(2);
  });
});
