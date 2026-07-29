import * as Sentry from '@sentry/nestjs';

/**
 * Sentry has to initialise before any instrumented module is imported, which is
 * why this is a standalone file imported on the very first line of `main.ts` and
 * `api/index.ts` rather than a Nest provider.
 *
 * No DSN means no-op — the SDK simply doesn't send anything, so local
 * development needs no Sentry account.
 */
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV ?? 'development',
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  // Never let request bodies or headers into an error report — they carry
  // session cookies and presigned URLs (§15.1).
  sendDefaultPii: false,
});
