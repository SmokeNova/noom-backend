import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { folders, videos } from '../db/schema';
import { VideosService } from '../videos/videos.service';
import type { CreateFolderInput, DeleteFolderQuery, UpdateFolderInput } from './dto/folder.dto';
import {
  buildTree,
  depthOf,
  descendantIdsOf,
  subtreeHeightOf,
  type FolderNode,
  type FolderNodeInput,
} from './folder-tree';

type FolderRow = typeof folders.$inferSelect;

/**
 * Nested folders, capped at three levels (§13.1).
 *
 * Every method starts by reading **the caller's whole folder list**, and that is
 * a deliberate choice rather than an oversight. The cap is 20 folders per user,
 * so the list is twenty short rows; a recursive CTE per operation would be more
 * SQL, more round trips, and — the part that matters here — more wake-ups on a
 * database billed by the wall-clock minute rather than by the query (§2.3). One
 * read hands every rule in `folder-tree.ts` the whole graph it needs to decide
 * on, including the two that a single-row lookup cannot answer at all: whether a
 * move would create a cycle, and how tall the subtree coming along with it is.
 */
@Injectable()
export class FoldersService {
  private readonly logger = new Logger(FoldersService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly videos: VideosService,
  ) {}

  /** The whole tree, with each folder's direct video count (§16 `GET /folders`). */
  async tree(user: SessionUser): Promise<{ folders: FolderNode[]; maxFolders: number }> {
    const [rows, counts] = await Promise.all([this.ownedFolders(user), this.videoCounts(user)]);
    return { folders: buildTree(rows, counts), maxFolders: QUOTAS.maxFoldersPerUser };
  }

  async create(user: SessionUser, input: CreateFolderInput): Promise<FolderNode> {
    const rows = await this.ownedFolders(user);

    if (rows.length >= QUOTAS.maxFoldersPerUser) {
      throw new ForbiddenException({
        error: 'quota_folders_exceeded',
        message: `You have reached the limit of ${QUOTAS.maxFoldersPerUser} folders.`,
      });
    }

    const parentId = input.parentId ?? null;
    this.assertParentExists(parentId, rows);

    const parentDepth = depthOf(parentId, new Map(rows.map((r) => [r.id, r])));
    if (parentDepth + 1 > QUOTAS.maxFolderDepth) {
      throw new BadRequestException({
        error: 'folder_depth_exceeded',
        message: `Folders can only be nested ${QUOTAS.maxFolderDepth} levels deep.`,
      });
    }

    const [row] = await this.insertUnique(() =>
      this.db.insert(folders).values({ ownerId: user.id, parentId, name: input.name }).returning(),
    );

    this.logger.log(`Folder ${row.id} created for ${user.id}`);
    return this.toNode(row, parentDepth + 1, 0);
  }

  /**
   * Rename, move, or both.
   *
   * The move half is where the interesting refusals live, and all three come
   * from the same read: the destination must be the caller's, it must not be
   * inside the folder being moved (which would detach the subtree from the tree
   * entirely and leave it unreachable), and the subtree's own height has to fit
   * under the cap once it lands.
   */
  async update(user: SessionUser, folderId: string, input: UpdateFolderInput): Promise<FolderNode> {
    const rows = await this.ownedFolders(user);
    const current = rows.find((row) => row.id === folderId);
    if (!current) throw this.notFound();

    const patch: Partial<typeof folders.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name;

    let depth = depthOf(folderId, new Map(rows.map((r) => [r.id, r])));

    if (input.parentId !== undefined) {
      const parentId = input.parentId ?? null;
      this.assertParentExists(parentId, rows);

      if (parentId === folderId) {
        throw new BadRequestException({
          error: 'folder_cycle',
          message: 'A folder cannot be moved into itself.',
        });
      }

      const descendants = descendantIdsOf(folderId, rows);
      if (parentId && descendants.has(parentId)) {
        throw new BadRequestException({
          error: 'folder_cycle',
          message: 'A folder cannot be moved into one of its own subfolders.',
        });
      }

      const destinationDepth = depthOf(parentId, new Map(rows.map((r) => [r.id, r])));
      const height = subtreeHeightOf(folderId, rows);
      if (destinationDepth + height > QUOTAS.maxFolderDepth) {
        throw new BadRequestException({
          error: 'folder_depth_exceeded',
          message: `That move would nest folders more than ${QUOTAS.maxFolderDepth} levels deep.`,
        });
      }

      patch.parentId = parentId;
      depth = destinationDepth + 1;
    }

    const [row] = await this.insertUnique(() =>
      this.db.update(folders).set(patch).where(eq(folders.id, folderId)).returning(),
    );

    const counts = await this.videoCounts(user);
    return this.toNode(row, depth, counts.get(row.id) ?? 0);
  }

  /**
   * Deletes a folder and its subtree, and decides what happens to the videos
   * inside (§16).
   *
   * The child *folders* go either way — `ON DELETE CASCADE` on `parent_id` takes
   * them with the row, which is what both strategies want, since a folder whose
   * parent is gone is not something the sidebar can render. What differs is the
   * videos:
   *
   * - `move-to-root` clears their `folder_id` first, so they land in the
   *   library's top level rather than being orphaned. This is the default.
   * - `delete-contents` soft-deletes each one **through `VideosService`**, not
   *   with a bulk `UPDATE` here. That method is where the quota slot is handed
   *   back, the global ledger is decremented and a dangling multipart upload is
   *   aborted; a second, faster path that skipped any of it would leak budget in
   *   a way that only shows up as a storage tier filling with nothing in it.
   *
   * The `folder_id` clear happens *before* the delete rather than relying on the
   * column's `ON DELETE SET NULL`. Both end in the same place, but doing it
   * explicitly means the strategy is legible in this file instead of being a
   * property of a foreign key three modules away.
   */
  async remove(user: SessionUser, folderId: string, query: DeleteFolderQuery): Promise<void> {
    const rows = await this.ownedFolders(user);
    const current = rows.find((row) => row.id === folderId);
    if (!current) throw this.notFound();

    const ids = [folderId, ...descendantIdsOf(folderId, rows)];

    if (query.strategy === 'delete-contents') {
      const doomed = await this.db
        .select({ id: videos.id })
        .from(videos)
        .where(
          and(
            eq(videos.ownerId, user.id),
            inArray(videos.folderId, ids),
            isNull(videos.deletedAt),
            ne(videos.status, 'deleted'),
          ),
        );

      for (const video of doomed) await this.videos.softDelete(user, video.id);
    } else {
      await this.db
        .update(videos)
        .set({ folderId: null, updatedAt: new Date() })
        .where(and(eq(videos.ownerId, user.id), inArray(videos.folderId, ids)));
    }

    await this.db
      .delete(folders)
      .where(and(eq(folders.id, folderId), eq(folders.ownerId, user.id)));
    this.logger.log(`Folder ${folderId} deleted (${query.strategy}) for ${user.id}`);
  }

  private async ownedFolders(user: SessionUser): Promise<FolderRow[]> {
    return this.db.select().from(folders).where(eq(folders.ownerId, user.id));
  }

  private async videoCounts(user: SessionUser): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ folderId: videos.folderId, total: count() })
      .from(videos)
      .where(
        and(
          eq(videos.ownerId, user.id),
          isNull(videos.deletedAt),
          ne(videos.status, 'deleted'),
          sql`${videos.folderId} IS NOT NULL`,
        ),
      )
      .groupBy(videos.folderId);

    return new Map(rows.filter((r) => r.folderId).map((r) => [r.folderId as string, r.total]));
  }

  private assertParentExists(parentId: string | null, rows: FolderNodeInput[]): void {
    if (parentId && !rows.some((row) => row.id === parentId)) throw this.notFound();
  }

  /**
   * Turns the unique-index violation into the 409 the UI can explain.
   *
   * The check could be done with a `SELECT` first, and it would be wrong: two
   * requests creating "Demos" at the same moment both read "no such name" and
   * both insert. The index is the thing that actually decides, so the code that
   * decides is the code that catches it. `23505` is Postgres' unique_violation.
   */
  private async insertUnique<T>(work: () => Promise<T[]>): Promise<T[]> {
    try {
      return await work();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          error: 'folder_name_taken',
          message: 'A folder with that name is already here.',
        });
      }
      throw error;
    }
  }

  /** 404 rather than 403 for someone else's folder, for §15.1's enumeration reason. */
  private notFound(): NotFoundException {
    return new NotFoundException({ error: 'folder_not_found', message: 'Folder not found.' });
  }

  private toNode(row: FolderRow, depth: number, videoCount: number): FolderNode {
    return {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      depth,
      videoCount,
      children: [],
    };
  }
}

/**
 * Postgres' `unique_violation`, found through Drizzle's wrapper.
 *
 * The chain walk is the load-bearing part. Drizzle re-throws a failed statement
 * as its own `DrizzleQueryError` — the message is the SQL, and the driver's
 * error with the `code` on it is the `cause`. Checking only the top-level object
 * finds nothing and turns every duplicate folder name into a 500, which is
 * exactly what happened the first time this ran against a real database.
 */
function isUniqueViolation(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth += 1) {
    if (typeof current === 'object' && 'code' in current && current.code === '23505') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
