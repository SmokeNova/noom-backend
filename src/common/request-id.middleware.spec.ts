import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { REQUEST_ID_HEADER, getRequestId, requestIdMiddleware } from './request-id.middleware';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function run(headers: Record<string, string | string[]> = {}) {
  const req = { headers } as unknown as Request;
  const res = { setHeader: vi.fn() } as unknown as Response;
  const next = vi.fn() as unknown as NextFunction;

  requestIdMiddleware(req, res, next);
  return { req, res, next };
}

describe('requestIdMiddleware', () => {
  it('generates a uuid when none is supplied', () => {
    const { res } = run();
    const [name, value] = (res.setHeader as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      string,
    ];

    expect(name).toBe(REQUEST_ID_HEADER);
    expect(value).toMatch(UUID);
  });

  it('adopts an inbound id so the web app can correlate its logs', () => {
    const { req, res } = run({ [REQUEST_ID_HEADER]: 'web-abc-123' });

    expect(getRequestId(req)).toBe('web-abc-123');
    expect(res.setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'web-abc-123');
  });

  it('replaces a blank inbound id rather than propagating it', () => {
    const { req } = run({ [REQUEST_ID_HEADER]: '   ' });
    expect(getRequestId(req)).toMatch(UUID);
  });

  it('takes the first value of a repeated header', () => {
    const { req } = run({ [REQUEST_ID_HEADER]: ['first', 'second'] });
    expect(getRequestId(req)).toBe('first');
  });

  it('writes the id back onto the request so downstream code can read it', () => {
    const { req, res } = run();
    const value = (res.setHeader as ReturnType<typeof vi.fn>).mock.calls[0][1] as string;
    expect(getRequestId(req)).toBe(value);
  });

  it('always continues the chain', () => {
    const { next } = run();
    expect(next).toHaveBeenCalledOnce();
  });

  it('generates a distinct id per request', () => {
    const ids = new Set(Array.from({ length: 50 }, () => getRequestId(run().req)));
    expect(ids.size).toBe(50);
  });
});
