import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  type ArgumentsHost,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter, type ErrorBody } from './all-exceptions.filter';

/**
 * The SDK no-ops without a DSN, so this could be left real — but then the test
 * would assert nothing. Mocking the one function makes "what gets reported"
 * observable, which is the whole behaviour under test.
 */
const captureException = vi.hoisted(() => vi.fn());
vi.mock('@sentry/nestjs', () => ({ captureException }));

function hostFor(requestId?: string) {
  const json = vi.fn();
  const res = {
    status: vi.fn().mockReturnThis(),
    json,
    getHeader: vi.fn().mockReturnValue(requestId),
  };
  const req = { method: 'POST', url: '/videos' };

  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;

  return { host, res, body: () => json.mock.calls[0]?.[0] as ErrorBody };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;

  beforeEach(() => {
    captureException.mockClear();
    filter = new AllExceptionsFilter();
    // The filter logs a stack on 5xx; keep the suite output readable.
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  it('flattens an unknown throw to a 500 with no detail', () => {
    const { host, res, body } = hostFor();
    filter.catch(new Error('Connection terminated: password authentication failed'), host);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(body()).toMatchObject({
      statusCode: 500,
      error: 'internal_error',
      message: 'Something went wrong',
    });
  });

  it('never leaks a driver message on an unhandled error', () => {
    const { host, body } = hostFor();
    filter.catch(new Error('relation "videos" does not exist'), host);
    expect(JSON.stringify(body())).not.toContain('videos');
  });

  it('preserves the status and message of an HttpException', () => {
    const { host, res, body } = hostFor();
    filter.catch(new NotFoundException('Video not found'), host);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(body()).toMatchObject({ statusCode: 404, message: 'Video not found' });
  });

  it.each([
    [new NotFoundException(), 'not_found'],
    [new ForbiddenException(), 'forbidden'],
    [new BadRequestException(), 'bad_request'],
  ])('derives a snake_case error code from %s', (exception, expected) => {
    const { host, body } = hostFor();
    filter.catch(exception, host);
    expect(body().error).toBe(expected);
  });

  it('keeps an explicit error code from the thrown payload', () => {
    const { host, body } = hostFor();
    filter.catch(
      new HttpException(
        { statusCode: 507, error: 'storage_full', message: 'Storage is full' },
        507,
      ),
      host,
    );

    expect(body()).toMatchObject({ statusCode: 507, error: 'storage_full' });
  });

  it('joins the array of messages a validation pipe produces', () => {
    const { host, body } = hostFor();
    filter.catch(
      new BadRequestException(['title is required', 'sizeBytes must be a number']),
      host,
    );
    expect(body().message).toBe('title is required; sizeBytes must be a number');
  });

  it('echoes the request id so a report can be traced to one log line', () => {
    const { host, body } = hostFor('req-abc-123');
    filter.catch(new Error('boom'), host);
    expect(body().requestId).toBe('req-abc-123');
  });

  it('omits requestId when the interceptor did not set one', () => {
    const { host, body } = hostFor(undefined);
    filter.catch(new Error('boom'), host);
    expect(body().requestId).toBeUndefined();
  });

  /**
   * A global filter never re-throws, so this is the last place an exception can
   * be reported — and for a while it reported nothing, which made the docblock's
   * "and to Sentry" untrue. The split is the point of the test: a 404 for a slug
   * that is not there is the system working, and paging on it trains people to
   * ignore the alerts that matter.
   */
  describe('Sentry reporting', () => {
    it('reports a 500 with the request id attached', () => {
      const { host } = hostFor('req-abc-123');
      const boom = new Error('Connection terminated');

      filter.catch(boom, host);

      expect(captureException).toHaveBeenCalledWith(boom, {
        tags: { requestId: 'req-abc-123' },
      });
    });

    it('does not report an ordinary refusal', () => {
      for (const exception of [
        new NotFoundException({ error: 'video_not_found', message: 'Video not found.' }),
        new BadRequestException('title is required'),
        new ForbiddenException({ error: 'password_required', message: 'Password required.' }),
        new HttpException({ statusCode: 429, error: 'rate_limited' }, 429),
      ]) {
        filter.catch(exception, hostFor().host);
      }

      expect(captureException).not.toHaveBeenCalled();
    });
  });
});
