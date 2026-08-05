import { isNull } from 'drizzle-orm';
import {
  type AnyPgColumn,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

/**
 * Adjacency list. Depth is capped at `QUOTAS.maxFolderDepth` in the service
 * layer rather than the schema, which keeps recursive CTEs cheap and bounded.
 */
export const folders = pgTable(
  'folders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id').references((): AnyPgColumn => folders.id, {
      onDelete: 'cascade',
    }),
    name: varchar('name', { length: 100 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('folders_owner_parent_idx').on(t.ownerId, t.parentId),
    uniqueIndex('folders_unique_name_idx').on(t.ownerId, t.parentId, t.name),
    /**
     * The root's half of the same constraint, and it is not redundant.
     *
     * `folders_unique_name_idx` above never fires for a top-level folder,
     * because `parent_id` is NULL there and SQL says two NULLs are *distinct* —
     * so a unique index containing one constrains nothing. Without this second,
     * partial index, "Work" and "Work" can both sit at the root while the same
     * pair inside any folder is refused, which is the kind of rule that reads as
     * a bug in the UI rather than as the standard being followed.
     */
    uniqueIndex('folders_unique_root_name_idx').on(t.ownerId, t.name).where(isNull(t.parentId)),
  ],
);
