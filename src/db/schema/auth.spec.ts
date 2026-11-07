import { getAuthTables } from 'better-auth/db';
import { getTableColumns, getTableName } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { account, session, user, verification } from './auth';

/**
 * Guards our hand-written auth tables against Better Auth's own definition.
 *
 * The plan says to let `@better-auth/cli generate` emit these so upgrades stay
 * clean (§5.2). That CLI can't be used here — it loads a module-level `auth`
 * export, and ours is a `createAuth(db, env)` factory — so this test does the
 * same job better: it asserts the shape on every CI run instead of relying on
 * someone remembering to re-run a generator after `npm update better-auth`.
 *
 * If this fails after an upgrade, read the diff, update `auth.ts`, and generate
 * a migration. Do not weaken the assertion.
 */
const authTables = getAuthTables({
  emailAndPassword: { enabled: false },
  socialProviders: { google: { clientId: 'x', clientSecret: 'y' } },
  session: {
    additionalFields: {
      supportGrantId: { type: 'string', required: false, input: false },
    },
  },
});

/** Better Auth field names are camelCase; our columns are snake_case. */
const toSnakeCase = (value: string) => value.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

function columnNamesOf(table: PgTable): Set<string> {
  return new Set(Object.values(getTableColumns(table)).map((column) => column.name));
}

const CASES = [
  ['user', user],
  ['session', session],
  ['account', account],
  ['verification', verification],
] as const satisfies readonly (readonly [string, PgTable])[];

describe('Better Auth schema parity', () => {
  it('declares every table Better Auth expects', () => {
    expect(Object.keys(authTables).sort()).toEqual(['account', 'session', 'user', 'verification']);
  });

  it.each(CASES)('%s uses the table name Better Auth queries', (key, table) => {
    expect(getTableName(table)).toBe(authTables[key].modelName);
  });

  it.each(CASES)('%s has a column for every Better Auth field', (key, table) => {
    const ours = columnNamesOf(table);
    const missing = Object.keys(authTables[key].fields)
      .map(toSnakeCase)
      .filter((field) => !ours.has(field));

    expect(missing).toEqual([]);
  });

  it.each(CASES)('%s has an id primary key, which Better Auth assumes', (_key, table) => {
    const columns = Object.values(getTableColumns(table));
    const id = columns.find((column) => column.name === 'id');

    expect(id?.primary).toBe(true);
  });

  it.each(CASES)('%s declares no columns Better Auth does not know about', (key, table) => {
    // App-owned columns belong in `user_profile`, not in Better Auth's tables —
    // that separation is what keeps upgrades mechanical (§5.2).
    const expected = new Set(['id', ...Object.keys(authTables[key].fields).map(toSnakeCase)]);
    const extra = [...columnNamesOf(table)].filter((column) => !expected.has(column));

    expect(extra).toEqual([]);
  });
});
