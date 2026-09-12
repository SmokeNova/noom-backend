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

  /**
   * The whole point of this block: "Validation failed" on its own is
   * indistinguishable from a bad uuid, a missing title and a duration over the
   * cap, and that is what every rejected body in the API used to say.
   */
  describe('zod validation detail', () => {
    /** What `nestjs-zod`'s `ZodValidationException` actually throws. */
    function zodException(issues: unknown[]) {
      const exception = new BadRequestException({
        statusCode: 400,
        message: 'Validation failed',
        errors: issues,
      });
      Object.defineProperty(exception, 'name', { value: 'ZodValidationException' });
      return exception;
    }

    it('names the field and the reason instead of "Validation failed"', () => {
      const { host, body } = hostFor();
      filter.catch(
        zodException([
          {
            code: 'too_big',
            path: ['title'],
            message: 'Too big: expected string to have <=200 characters',
          },
        ]),
        host,
      );

      expect(body().message).toBe('title: Too big: expected string to have <=200 characters');
      expect(body().details).toEqual([
        {
          path: 'title',
          code: 'too_big',
          message: 'Too big: expected string to have <=200 characters',
        },
      ]);
    });

    it('reports an unrecognised key against the body rather than nowhere', () => {
      const { host, body } = hostFor();
      filter.catch(
        zodException([
          { code: 'unrecognized_keys', path: [], message: 'Unrecognized key: "legacyField"' },
        ]),
        host,
      );

      expect(body().message).toBe('Unrecognized key: "legacyField"');
      expect(body().details?.[0]).toMatchObject({ path: '', code: 'unrecognized_keys' });
    });

    it('writes a nested path the way a caller would address it', () => {
      const { host, body } = hostFor();
      filter.catch(
        zodException([
          { code: 'invalid_type', path: ['parts', 0, 'etag'], message: 'Invalid input' },
        ]),
        host,
      );
      expect(body().details?.[0].path).toBe('parts[0].etag');
    });

    it('summarises the first three and counts the rest', () => {
      const { host, body } = hostFor();
      filter.catch(
        zodException(
          ['a', 'b', 'c', 'd', 'e'].map((f) => ({
            code: 'invalid_type',
            path: [f],
            message: 'Invalid',
          })),
        ),
        host,
      );

      expect(body().message).toBe('a: Invalid; b: Invalid; c: Invalid (and 2 more)');
      expect(body().details).toHaveLength(5);
    });

    /**
     * A `ZodSerializationException` is a 500 — *our* response failed *our* own
     * schema. The shape of an internal DTO is not something a caller is owed.
     */
    it('says nothing about a response that failed our own schema', () => {
      const { host, body } = hostFor();
      const exception = new HttpException(
        {
          statusCode: 500,
          message: 'Validation failed',
          errors: [{ path: ['storageKey'], message: 'Required' }],
        },
        500,
      );
      filter.catch(exception, host);

      expect(body().details).toBeUndefined();
      expect(JSON.stringify(body())).not.toContain('storageKey');
    });

    it('leaves an ordinary exception alone', () => {
      const { host, body } = hostFor();
      filter.catch(
        new NotFoundException({ error: 'video_not_found', message: 'Video not found.' }),
        host,
      );
      expect(body().details).toBeUndefined();
      expect(body().message).toBe('Video not found.');
    });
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

      expect(captureException).toHaveBeenCalledWith(
        boom,
        expect.objectContaining({
          tags: { feature: 'http', operation: 'request', code: 'internal_error' },
          contexts: {
            failure: expect.objectContaining({
              requestId: 'req-abc-123',
              status: 500,
              route: 'POST /videos',
            }),
          },
        }),
      );
    });

    it('does not report an ordinary refusal', () => {
      for (const exception of [
        new NotFoundException({ error: 'video_not_found', message: 'Video not found.' }),
        new BadRequestException('title is required'),
        new ForbiddenException({ error: 'download_disabled', message: 'Download disabled.' }),
        new HttpException({ statusCode: 429, error: 'rate_limited' }, 429),
        new HttpException({ statusCode: 503, error: 'ai_disabled' }, 503),
        new HttpException({ statusCode: 507, error: 'storage_full' }, 507),
      ]) {
        filter.catch(exception, hostFor().host);
      }

      expect(captureException).not.toHaveBeenCalled();
    });
  });
});
