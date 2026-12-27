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
export const E2E_ADMIN_SECRET = 'ab'.repeat(32);

const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/noom_test',
  BETTER_AUTH_SECRET: 'e'.repeat(32),
  PUBLIC_ORIGIN: 'http://localhost:3000',
  RESEND_API_KEY: 're_test_never_sent',
  S3_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  S3_ACCESS_KEY_ID: 'test-key-id',
  S3_SECRET_ACCESS_KEY: 'test-key-secret',
  S3_BUCKET: 'noom-media-test',
  PROXY_SHARED_SECRET: E2E_PROXY_SECRET,
  NOOM_ADMIN_SECRET: E2E_ADMIN_SECRET,
  // Nothing here for rate limiting: it is in-process and unconfigured (§14.2).

  /**
   * **Deliberately blanked** — the empty string is the sentinel below that
   * *deletes* the variable rather than defaulting it.
   *
   * Every other entry here is a placeholder that reaches nothing real. This one
   * is different, because `ConfigModule` loads the developer's `.env`, so a real
   * `GENAI_API_KEY` would be present and the transcript routes would make live,
   * billable calls to Google from `npm test`. Deleting it holds the suite to the
   * promise the README makes — the whole thing runs offline — and has the side
   * benefit of exercising the "no provider configured" path, which is the one a
   * fresh clone and CI both take.
   *
   * The provider adapter is tested against a stubbed `fetch` in
   * `src/ai/gemini-transcription.provider.spec.ts`; the real request shape was
   * verified by hand against the live API.
   */
  GENAI_API_KEY: '',
  // Same reason: a gateway set in the shell must not turn `npm test` into live calls.
  AI_GATEWAY_URL: '',
  AI_GATEWAY_API_KEY: '',
};

for (const [key, value] of Object.entries(TEST_ENV)) {
  if (value === '') {
    delete process.env[key];
  } else {
    process.env[key] ??= value;
  }
}
