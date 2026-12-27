import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** A single-use grant and its audit trail. Customer IDs survive account deletion for auditing. */
export const supportGrant = pgTable(
  'support_grant',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nonce: text('nonce').notNull().unique(),
    codeHash: text('code_hash').notNull().unique(),
    actorId: text('actor_id').notNull(),
    userId: text('user_id').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    exitedAt: timestamp('exited_at', { withTimezone: true }),
  },
  (table) => [index('support_grant_issued_at_idx').on(table.issuedAt)],
);
