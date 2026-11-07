/**
 * The whole database, re-exported flat. `drizzle(pool, { schema })` takes this
 * module, so anything not exported here is invisible to the query builder and
 * to drizzle-kit's migration diffing.
 */
export * from './enums';
export * from './auth';
export * from './support-grant';
export * from './user-profile';
export * from './videos';
export * from './views';
export * from './transcripts';
export * from './app-state';
