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
 * The thing that genuinely needs a database — concurrent admission against one
 * budget — is tested against a real Postgres in
 * `src/governor/storage-governor.integration.spec.ts`. Not Testcontainers, as
 * §21 assumed: that needs a Docker daemon, which neither this machine nor the
 * free CI has, so it points at `TEST_DATABASE_URL` and skips without it.
 */
const BUILDER_METHODS = [
  'from',
  'where',
  'limit',
  'offset',
  'orderBy',
  'groupBy',
  'innerJoin',
  'leftJoin',
  'values',
  'set',
  'onConflictDoNothing',
  'onConflictDoUpdate',
  'returning',
  /** `SELECT ... FOR UPDATE` — the row lock every quota check takes. */
  'for',
] as const;

type BuilderMethod = (typeof BUILDER_METHODS)[number];

/** Every call's full argument list, per method, in the order they were made. */
type BuilderCalls = Partial<Record<BuilderMethod, unknown[][]>>;

/**
 * What a fake chain is: a thenable that resolves the rows, plus the builder
 * methods, each returning the chain again.
 *
 * Typed as itself rather than as `T[]` so a spec cannot reach for `.length` or
 * index into it and quietly get `undefined` — awaiting is the only way to the
 * rows, which is how the real builder behaves too.
 */
export type FakeQueryBuilder<T> = PromiseLike<T[]> & {
  [M in BuilderMethod]: (...args: unknown[]) => FakeQueryBuilder<T>;
};

const CALLS = Symbol('fake-db-calls');

export function queryResult<T>(rows: T[]): FakeQueryBuilder<T> {
  const calls: BuilderCalls = {};

  const node: Record<string | symbol, unknown> = {
    [CALLS]: calls,
    then: (onFulfilled?: (value: T[]) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(rows).then(onFulfilled, onRejected),
  };

  for (const method of BUILDER_METHODS) {
    // Variadic, and the whole list is kept: `orderBy(a, b)` is one call with two
    // arguments, not two calls, and a fake that dropped the rest would go on
    // silently answering `payloadOf` with the first.
    node[method] = (...args: unknown[]) => {
      (calls[method] ??= []).push(args);
      return node;
    };
  }

  return node as unknown as FakeQueryBuilder<T>;
}

/** The first argument the chain's first `.values(...)` / `.set(...)` saw. */
export function payloadOf<T = Record<string, unknown>>(
  builder: unknown,
  method: BuilderMethod,
): T | undefined {
  const calls = (builder as Record<symbol, BuilderCalls | undefined>)[CALLS];
  return calls?.[method]?.[0]?.[0] as T | undefined;
}

/**
 * Whether a chain used a given builder method at all.
 *
 * For the handful of methods whose *presence* is the behaviour rather than
 * their arguments — `onConflictDoNothing`, which is what makes a second
 * identical write a no-op instead of a duplicate-key error.
 */
export function calledBuilderMethod(builder: unknown, method: BuilderMethod): boolean {
  const calls = (builder as Record<symbol, BuilderCalls | undefined>)[CALLS];
  return (calls?.[method]?.length ?? 0) > 0;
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
 *
 * `transaction` runs its callback against this same object rather than a
 * separate one, so a spec queues results for statements inside and outside a
 * transaction in one sequence and does not have to know which is which. What
 * that cannot model is rollback or isolation — the two things a fake has no
 * business claiming — and anything resting on them belongs in
 * `storage-governor.integration.spec.ts`, against a real Postgres.
 */
export function fakeDatabase(): FakeDatabase {
  const select = vi.fn(() => queryResult([]));
  const insert = vi.fn(() => queryResult([]));
  const update = vi.fn(() => queryResult([]));
  const remove = vi.fn(() => queryResult([]));

  const db: Record<string, unknown> = { select, insert, update, delete: remove };
  db.transaction = (fn: (tx: unknown) => unknown) => fn(db);

  return {
    db: db as unknown as Database,
    select,
    insert,
    update,
    delete: remove,
  };
}
