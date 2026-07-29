/**
 * The whole database, re-exported flat. `drizzle(pool, { schema })` takes this
 * module, so anything not exported here is invisible to the query builder and
 * to drizzle-kit's migration diffing.
 */
export * from './enums';
export * from './auth';
export * from './user-profile';
export * from './folders';
export * from './videos';
export * from './video-access';
export * from './comments';
export * from './views';
export * from './transcripts';
export * from './app-state';
