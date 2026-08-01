/**
 * Loaded via `setupFiles` in `vitest.config.ts`, i.e. **before** any test module
 * is imported.
 *
 * That ordering matters: `ConfigModule.forRoot({ validate })` runs at import
 * time, so `import { AppModule }` in a spec would throw on a missing
 * `DATABASE_URL` long before a `beforeAll` hook could stub anything.
 *
 * These are syntactically valid placeholders that reach nothing real — the
 * database, storage and auth providers are all overridden in the specs.
 */
export const E2E_PROXY_SECRET = 'e2e-proxy-secret-value';

const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/noom_test',
  BETTER_AUTH_SECRET: 'e'.repeat(32),
  PUBLIC_ORIGIN: 'http://localhost:3000',
  S3_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  S3_ACCESS_KEY_ID: 'test-key-id',
  S3_SECRET_ACCESS_KEY: 'test-key-secret',
  S3_BUCKET: 'noom-media-test',
  PROXY_SHARED_SECRET: E2E_PROXY_SECRET,
  // Nothing here for rate limiting: it is in-process and unconfigured (§14.2).
};

for (const [key, value] of Object.entries(TEST_ENV)) {
  if (value === '') {
    delete process.env[key];
  } else {
    process.env[key] ??= value;
  }
}
