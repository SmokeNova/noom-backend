import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const captureException = vi.hoisted(() => vi.fn(() => 'event-id'));
const captureMessage = vi.hoisted(() => vi.fn(() => 'message-id'));
vi.mock('@sentry/nestjs', () => ({ captureException, captureMessage }));

import { ErrorReporter } from './error-reporter';

describe('ErrorReporter', () => {
  const reporter = new ErrorReporter();

  beforeEach(() => {
    captureException.mockClear();
    captureMessage.mockClear();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('reports an unexpected failure with stable context', () => {
    const error = new Error('Database unavailable');
    expect(
      reporter.capture(error, {
        feature: 'storage',
        operation: 'reconcile',
        requestId: 'req-123',
        status: 500,
        code: 'internal_error',
      }),
    ).toBe('event-id');

    expect(captureException).toHaveBeenCalledWith(
      error,
      expect.objectContaining({
        tags: { feature: 'storage', operation: 'reconcile', code: 'internal_error' },
        contexts: {
          failure: expect.objectContaining({ requestId: 'req-123', status: 500 }),
        },
      }),
    );
  });

  it('does not report cancellation, expected failures, or one object twice', () => {
    reporter.capture(new DOMException('Cancelled', 'AbortError'), {
      feature: 'upload',
      operation: 'send',
    });
    reporter.capture(new Error('Expected'), {
      feature: 'upload',
      operation: 'admission',
      expected: true,
    });

    const repeated = new Error('boom');
    reporter.capture(repeated, { feature: 'jobs', operation: 'run' });
    reporter.capture(repeated, { feature: 'jobs', operation: 'outer_boundary' });

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(repeated, expect.any(Object));
  });

  it('reports operational messages without accepting arbitrary extra data', () => {
    reporter.captureMessage('Storage budget reached the automatic upload stop', {
      feature: 'storage',
      operation: 'budget_trip',
      level: 'warning',
    });

    expect(captureMessage).toHaveBeenCalledWith(
      'Storage budget reached the automatic upload stop',
      expect.objectContaining({ level: 'warning' }),
    );
  });
});
