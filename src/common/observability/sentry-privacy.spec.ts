import { describe, expect, it } from 'vitest';
import { sanitizeUrl, scrubSentryEvent, scrubText } from './sentry-privacy';

describe('Sentry privacy', () => {
  it('removes request and recording data while retaining diagnostics', () => {
    const event = scrubSentryEvent({
      message: 'Request to /videos/1b9d770e-4d11-4d2b-91bb-bb56f2019988 failed for me@example.com',
      request: {
        url: 'https://api.noom.test/watch/private-slug?token=secret',
        headers: { cookie: 'session=secret' },
        cookies: { session: 'secret' },
        data: { title: 'Private roadmap', transcript: 'spoken words' },
      },
      user: { id: 'user-123', email: 'me@example.com' },
      extra: {
        operation: 'transcribe',
        description: 'private description',
        storageKey: 'videos/user/private.webm',
      },
    });

    expect(event.request).toEqual({ url: 'https://api.noom.test/watch/[slug]' });
    expect(event.user).toEqual({ id: 'user-123' });
    expect(event.extra).toEqual({ operation: 'transcribe' });
    expect(event.message).toContain('/videos/[id]');
    expect(JSON.stringify(event)).not.toMatch(/example\.com|secret|roadmap|spoken words/i);
  });

  it('removes queries and dynamic identifiers from URLs and exception text', () => {
    expect(
      sanitizeUrl('/videos/1b9d770e-4d11-4d2b-91bb-bb56f2019988/transcript?authorization=secret'),
    ).toBe('/videos/[id]/transcript');
    expect(scrubText('Bearer abc.def for person@example.com')).toBe(
      'Bearer [redacted] for [email]',
    );
  });
});
