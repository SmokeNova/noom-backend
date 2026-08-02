import { vi } from 'vitest';
import type { Database } from '../src/db/database.module';

/**
 * A Drizzle query builder is a chain that is also a promise — `db.select()
 * .from(t).where(c).limit(1)` is awaited, not `.execute()`d. This fake
 * reproduces exactly that shape: every builder method returns the same node,
 * and awaiting it resolves the rows the test handed in.
 *
 * It deliberately does not assert which methods were called or in what order.
 * Those are Drizzle's business, and a test that pinned them would fail on a
 * query rewrite that changed nothing observable. What the specs check is the
 * behaviour built on top: which rows come back, what gets written, and what
 * happens when a row is missing — with `payloadOf` for the one case where the
 * written value is the point.
 *
 * Real Postgres arrives with Testcontainers in Phase 2, where the thing worth
 * testing (concurrent admission against one budget) genuinely needs a database
 * (§21).
 */
const BUILDER_METHODS = [
  'from',
  'where',
  'limit',
  'orderBy',
  'values',
  'set',
  'onConflictDoNothing',
  'onConflictDoUpdate',
  'returning',
] as const;

type BuilderMethod = (typeof BUILDER_METHODS)[number];

const CALLS = Symbol('fake-db-calls');

export function queryResult<T>(rows: T[]): T[] {
  const calls: Partial<Record<BuilderMethod, unknown[]>> = {};

  const node: Record<string | symbol, unknown> = {
    [CALLS]: calls,
    then: (onFulfilled?: (value: T[]) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(rows).then(onFulfilled, onRejected),
  };

  for (const method of BUILDER_METHODS) {
    node[method] = (arg: unknown) => {
      (calls[method] ??= []).push(arg);
      return node;
    };
  }

  return node as unknown as T[];
}

/** The first argument a chain saw for `.values(...)` / `.set(...)`, etc. */
export function payloadOf<T = Record<string, unknown>>(
  builder: unknown,
  method: BuilderMethod,
): T | undefined {
  const calls = (builder as Record<symbol, Partial<Record<BuilderMethod, unknown[]>>>)[CALLS];
  return calls?.[method]?.[0] as T | undefined;
}

export interface FakeDatabase {
  db: Database;
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
}

/**
 * Builds a `Database` whose four entry points are spies. Queue results with
 * `select.mockReturnValueOnce(queryResult([...]))` in call order.
 */
export function fakeDatabase(): FakeDatabase {
  const select = vi.fn(() => queryResult([]));
  const insert = vi.fn(() => queryResult([]));
  const update = vi.fn(() => queryResult([]));
  const remove = vi.fn(() => queryResult([]));

  return {
    db: { select, insert, update, delete: remove } as unknown as Database,
    select,
    insert,
    update,
    delete: remove,
  };
}
