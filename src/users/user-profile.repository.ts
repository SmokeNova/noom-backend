import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.module';
import { userProfile } from '../db/schema';

export type UserProfileRow = typeof userProfile.$inferSelect;

/**
 * The `user_profile` row is created by a Better Auth `user.create.after` hook
 * (`auth/auth.config.ts`) and re-asserted here on every read. Both, deliberately.
 *
 * The hook is not part of the transaction that inserts the `user` row — Better
 * Auth runs it afterwards — so there is a window in which a user exists and a
 * profile does not: the hook throws, the process is killed mid-sign-up, or a
 * row is created by some future path that forgets the hook. Treating a missing
 * profile as a 500 would turn any of those into an account that can sign in and
 * then fail on every request, with no way back short of a manual `INSERT`.
 *
 * So the read path heals it instead. That is only safe because the row is
 * derivable — it is defaults plus the name the user already gave us — and
 * because the insert is idempotent. Nothing here overwrites an existing row.
 *
 * Kept as plain functions over `Database` rather than an injectable service so
 * `createAuth(db, env)` can call it directly. A Nest provider would need
 * `AuthModule` to depend on `UsersModule`, which depends on `AuthGuard`, which
 * lives in `AuthModule`.
 */

/** Reads the profile, creating it first if this user somehow has none. */
export async function loadUserProfile(
  db: Database,
  userId: string,
  fallbackDisplayName: string | null,
): Promise<UserProfileRow> {
  const existing = await findUserProfile(db, userId);
  if (existing) return existing;

  return ensureUserProfile(db, userId, fallbackDisplayName);
}

/**
 * Creates the profile if it is missing and returns it either way.
 *
 * `onConflictDoNothing` makes this safe to call concurrently: the loser of the
 * race gets no row back from `returning()` and falls through to a read, rather
 * than a unique-violation 500.
 */
export async function ensureUserProfile(
  db: Database,
  userId: string,
  displayName: string | null,
): Promise<UserProfileRow> {
  const [created] = await db
    .insert(userProfile)
    .values({ userId, displayName: displayName?.slice(0, 80) ?? null })
    .onConflictDoNothing({ target: userProfile.userId })
    .returning();

  if (created) return created;

  const existing = await findUserProfile(db, userId);
  if (existing) return existing;

  // The insert did nothing and the row is not there: the only way to reach this
  // is a delete between the two statements, i.e. the account is being removed.
  throw new Error(`user_profile for ${userId} could not be created or read`);
}

async function findUserProfile(db: Database, userId: string): Promise<UserProfileRow | undefined> {
  const [row] = await db.select().from(userProfile).where(eq(userProfile.userId, userId)).limit(1);
  return row;
}
