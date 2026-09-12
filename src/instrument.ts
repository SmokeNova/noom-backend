import * as Sentry from '@sentry/nestjs';
import { scrubSentryBreadcrumb, scrubSentryEvent } from './common/observability/sentry-privacy';

/**
 * Sentry must initialize before any instrumented module is imported, which is
 * why `main.ts` imports this file first instead of registering a Nest provider.
 */
const dsn = process.env.SENTRY_DSN;

Sentry.init({
  dsn,
  // Development and tests keep the same reporting calls, but those calls only
  // write to the local Nest logger. A developer's shell cannot accidentally
  // consume the hosted project's event quota.
  enabled: process.env.NODE_ENV === 'production' && Boolean(dsn),
  environment: process.env.NODE_ENV ?? 'development',
  release: process.env.SENTRY_RELEASE,
  tracesSampleRate: sampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE, 0.05),
  sendDefaultPii: false,
  attachStacktrace: true,
  maxBreadcrumbs: 50,
  // Do not read request bodies into telemetry in the first place. The event
  // scrubber is a final safety net, not permission to collect sensitive bytes.
  integrations: (defaults) => [
    ...defaults.filter((integration) => integration.name !== 'Http'),
    Sentry.httpIntegration({ ignoreIncomingRequestBody: () => true }),
  ],
  beforeSend: scrubSentryEvent,
  beforeSendTransaction: scrubSentryEvent,
  beforeBreadcrumb: scrubSentryBreadcrumb,
});

function sampleRate(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}
