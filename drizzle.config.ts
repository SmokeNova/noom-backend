import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

/**
 * `drizzle-kit generate` diffs the TypeScript schema against the files in
 * `./drizzle` and needs no database, so an empty URL is fine there. `migrate`,
 * `push` and `studio` do connect, and will fail with a plain connection error if
 * this is unset — copy `.env.example` to `.env` first.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  casing: 'snake_case',
  strict: true,
  verbose: true,
});
