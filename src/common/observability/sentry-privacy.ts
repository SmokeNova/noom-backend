import type { Breadcrumb, Event } from '@sentry/nestjs';

const PRIVATE_KEY =
  /authorization|cookie|password|secret|token|body|payload|transcript|description|title|email|signed|presign|objectkey|storagekey/i;

/**
 * Removes values Noom never needs in telemetry.
 *
 * The SDK's `sendDefaultPii: false` is the first line of defence. This is the
 * second: caught exceptions and third-party integrations can still attach
 * arbitrary context, and this project handles session cookies, presigned object
 * URLs, transcript text, account emails, and recording titles. None of those
 * belong in an error tracker.
 */
export function scrubSentryEvent<T extends Event>(event: T): T {
  if (event.request) {
    event.request.url = sanitizeUrl(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
  }

  if (event.user) {
    event.user = event.user.id ? { id: String(event.user.id) } : undefined;
  }

  event.message = scrubText(event.message);
  if (event.logentry?.message) event.logentry.message = scrubText(event.logentry.message);
  if (event.transaction) event.transaction = sanitizeRouteText(event.transaction);

  for (const value of event.exception?.values ?? []) {
    value.value = scrubText(value.value);
  }

  event.extra = scrubRecord(event.extra);
  event.contexts = scrubRecord(event.contexts);
  event.tags = scrubRecord(event.tags);
  event.breadcrumbs = event.breadcrumbs
    ?.map(scrubSentryBreadcrumb)
    .filter((breadcrumb): breadcrumb is Breadcrumb => breadcrumb !== null);

  return event;
}

export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === 'console' && breadcrumb.level === 'debug') return null;

  return {
    ...breadcrumb,
    message: scrubText(breadcrumb.message),
    data: scrubRecord(breadcrumb.data),
  };
}

export function sanitizeUrl(value: string | undefined): string | undefined {
  if (!value) return value;

  try {
    const absolute = /^[a-z][a-z\d+.-]*:\/\//i.test(value);
    const parsed = new URL(value, 'https://redacted.invalid');
    const pathname = sanitizePath(parsed.pathname);
    return absolute ? `${parsed.protocol}//${parsed.host}${pathname}` : pathname;
  } catch {
    return scrubText(value)?.split('?')[0];
  }
}

export function scrubText(value: string | undefined): string | undefined {
  if (!value) return value;

  return value
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    .replace(/\bBasic\s+[A-Za-z0-9+/=]+/gi, 'Basic [redacted]')
    .replace(/([a-z][a-z\d+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, '$1[redacted]@')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\/(v|watch)\/[^\s/?]+/gi, '/$1/[slug]')
    .replace(/\/(videos|views|users|avatars)\/[0-9a-f]{8,}(?:-[0-9a-f-]{8,})?/gi, '/$1/[id]')
    .replace(/(https?:\/\/[^\s?#]+)\?[^\s]*/gi, '$1?[redacted]')
    .replace(
      /([?&](?:x-amz-[^=]+|authorization|signature|token|key|credential)\s*=)[^&\s]+/gi,
      '$1[redacted]',
    );
}

function sanitizeRouteText(value: string): string {
  return scrubText(value)?.split('?')[0] ?? value;
}

function sanitizePath(pathname: string): string {
  return pathname
    .replace(/\/(v|watch)\/[^/]+/gi, '/$1/[slug]')
    .replace(
      /\/(?:videos|views|users|avatars)\/[0-9a-f]{8,}(?:-[0-9a-f-]{8,})?/gi,
      (match) => `${match.slice(0, match.lastIndexOf('/'))}/[id]`,
    );
}

function scrubRecord<T>(value: T): T {
  return scrubUnknown(value, 0) as T;
}

function scrubUnknown(value: unknown, depth: number): unknown {
  if (depth > 4) return '[truncated]';
  if (typeof value === 'string') return scrubText(value);
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrubUnknown(item, depth + 1));

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (PRIVATE_KEY.test(key)) continue;
    result[key] = scrubUnknown(item, depth + 1);
  }
  return result;
}
