import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, payloadOf, queryResult, type FakeDatabase } from '../../test/fake-db';
import { TEST_USER } from '../../test/fixtures';
import { QUOTAS } from '../common/constants/quotas';
import type { VideosService } from '../videos/videos.service';
import { FoldersService } from './folders.service';

const WORK = '11111111-0000-4000-8000-000000000001';
const DEMOS = '11111111-0000-4000-8000-000000000002';
const Q3 = '11111111-0000-4000-8000-000000000003';
const ARCHIVE = '11111111-0000-4000-8000-000000000004';

const row = (id: string, name: string, parentId: string | null = null) => ({
  id,
  ownerId: TEST_USER.id,
  parentId,
  name,
  createdAt: new Date('2026-08-04T00:00:00Z'),
  updatedAt: new Date('2026-08-04T00:00:00Z'),
});

/** work > demos > q3, plus a sibling at the root. */
const FOLDERS = [
  row(WORK, 'Work'),
  row(DEMOS, 'Demos', WORK),
  row(Q3, 'Q3', DEMOS),
  row(ARCHIVE, 'Archive'),
];

describe('FoldersService', () => {
  let fake: FakeDatabase;
  let videos: { softDelete: ReturnType<typeof vi.fn> };
  let service: FoldersService;

  beforeEach(() => {
    fake = fakeDatabase();
    videos = { softDelete: vi.fn().mockResolvedValue(undefined) };
    service = new FoldersService(fake.db, videos as unknown as VideosService);
  });

  /** Every method reads the caller's whole folder list first. */
  const seedFolders = (rows = FOLDERS) => fake.select.mockReturnValueOnce(queryResult(rows));
  const seedCounts = (rows: { folderId: string; total: number }[] = []) =>
    fake.select.mockReturnValueOnce(queryResult(rows));

  describe('tree', () => {
    it('nests the rows and attaches the direct video counts', async () => {
      seedFolders();
      seedCounts([{ folderId: WORK, total: 2 }]);

      const { folders, maxFolders } = await service.tree(TEST_USER);

      expect(folders.map((f) => f.name)).toEqual(['Archive', 'Work']);
      expect(folders.find((f) => f.name === 'Work')?.videoCount).toBe(2);
      expect(maxFolders).toBe(QUOTAS.maxFoldersPerUser);
    });
  });

  describe('create', () => {
    it('files a folder under the parent it was given', async () => {
      seedFolders();
      const builder = queryResult([row('new', 'Notes', DEMOS)]);
      fake.insert.mockReturnValueOnce(builder);

      const node = await service.create(TEST_USER, { name: 'Notes', parentId: DEMOS });

      expect(payloadOf(builder, 'values')).toMatchObject({ parentId: DEMOS, name: 'Notes' });
      expect(node.depth).toBe(3);
    });

    it('refuses a fourth level', async () => {
      seedFolders();

      await expect(service.create(TEST_USER, { name: 'Q4', parentId: Q3 })).rejects.toMatchObject({
        status: 400,
        response: { error: 'folder_depth_exceeded' },
      });
      expect(fake.insert).not.toHaveBeenCalled();
    });

    it('refuses the twenty-first folder', async () => {
      seedFolders(
        Array.from({ length: QUOTAS.maxFoldersPerUser }, (_, i) =>
          row(`11111111-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`, `F${i}`),
        ),
      );

      await expect(service.create(TEST_USER, { name: 'One more' })).rejects.toMatchObject({
        status: 403,
        response: { error: 'quota_folders_exceeded' },
      });
    });

    /** 404 and not 403: a 403 would confirm someone else's folder id is real. */
    it('404s for a parent that is not the caller’s', async () => {
      seedFolders();

      await expect(
        service.create(TEST_USER, {
          name: 'Notes',
          parentId: '99999999-0000-4000-8000-000000000009',
        }),
      ).rejects.toMatchObject({ status: 404, response: { error: 'folder_not_found' } });
    });

    /**
     * The unique index decides, not a `SELECT` first — two requests creating
     * "Demos" together would both read "no such name" and both insert.
     */
    it('turns the index’s unique violation into a 409', async () => {
      seedFolders();
      fake.insert.mockImplementationOnce(() => {
        throw Object.assign(new Error('Failed query'), { cause: { code: '23505' } });
      });

      await expect(service.create(TEST_USER, { name: 'Work' })).rejects.toMatchObject({
        status: 409,
        response: { error: 'folder_name_taken' },
      });
    });

    it('lets an unrelated database error through unchanged', async () => {
      seedFolders();
      fake.insert.mockImplementationOnce(() => {
        throw Object.assign(new Error('connection terminated'), { cause: { code: '08006' } });
      });

      await expect(service.create(TEST_USER, { name: 'Work' })).rejects.toThrow(
        'connection terminated',
      );
    });
  });

  describe('update', () => {
    it('renames without moving when only a name is sent', async () => {
      seedFolders();
      const builder = queryResult([row(DEMOS, 'Demo reels', WORK)]);
      fake.update.mockReturnValueOnce(builder);
      seedCounts();

      await service.update(TEST_USER, DEMOS, { name: 'Demo reels' });

      expect(payloadOf(builder, 'set')).not.toHaveProperty('parentId');
    });

    /** `null` means the root; absent means "leave it where it is". */
    it('moves to the root when parentId is explicitly null', async () => {
      seedFolders();
      const builder = queryResult([row(DEMOS, 'Demos', null)]);
      fake.update.mockReturnValueOnce(builder);
      seedCounts();

      await service.update(TEST_USER, DEMOS, { parentId: null });

      expect(payloadOf(builder, 'set')).toMatchObject({ parentId: null });
    });

    it('refuses a move into itself', async () => {
      seedFolders();

      await expect(service.update(TEST_USER, WORK, { parentId: WORK })).rejects.toMatchObject({
        status: 400,
        response: { error: 'folder_cycle' },
      });
    });

    /**
     * The one that would detach a subtree from the tree entirely: `work` would
     * become a child of its own grandchild and neither would be reachable.
     */
    it('refuses a move into its own descendant', async () => {
      seedFolders();

      await expect(service.update(TEST_USER, WORK, { parentId: Q3 })).rejects.toMatchObject({
        status: 400,
        response: { error: 'folder_cycle' },
      });
    });

    /**
     * `work` itself would land at depth 2, which is legal — its grandchild would
     * land at depth 4, which is not. Checking only the destination misses this.
     */
    it('refuses a move that would push the subtree past the cap', async () => {
      seedFolders();

      await expect(service.update(TEST_USER, WORK, { parentId: ARCHIVE })).rejects.toMatchObject({
        status: 400,
        response: { error: 'folder_depth_exceeded' },
      });
    });

    it('404s for a folder that is not the caller’s', async () => {
      seedFolders([]);

      await expect(service.update(TEST_USER, WORK, { name: 'Mine now' })).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe('remove', () => {
    /**
     * The default, and the reversible one. A folder is an organising device;
     * deleting it should not be read as "and delete the recordings".
     */
    it('move-to-root unfiles the videos in the whole subtree', async () => {
      seedFolders();
      const builder = queryResult([]);
      fake.update.mockReturnValueOnce(builder);

      await service.remove(TEST_USER, WORK, { strategy: 'move-to-root' });

      expect(payloadOf(builder, 'set')).toMatchObject({ folderId: null });
      expect(videos.softDelete).not.toHaveBeenCalled();
      expect(fake.delete).toHaveBeenCalled();
    });

    /**
     * Through `VideosService`, never a bulk `UPDATE` here. That method is the
     * only place the quota slot is handed back, the global ledger is
     * decremented and a dangling multipart is aborted — a faster path that
     * skipped any of it would leak budget invisibly.
     */
    it('delete-contents soft-deletes each video through VideosService', async () => {
      seedFolders();
      fake.select.mockReturnValueOnce(queryResult([{ id: 'video-1' }, { id: 'video-2' }]));

      await service.remove(TEST_USER, WORK, { strategy: 'delete-contents' });

      expect(videos.softDelete).toHaveBeenCalledTimes(2);
      expect(videos.softDelete).toHaveBeenCalledWith(TEST_USER, 'video-1');
    });

    it('404s for a folder that is not the caller’s', async () => {
      seedFolders([]);

      await expect(
        service.remove(TEST_USER, WORK, { strategy: 'move-to-root' }),
      ).rejects.toMatchObject({ status: 404 });
      expect(fake.delete).not.toHaveBeenCalled();
    });
  });
});
