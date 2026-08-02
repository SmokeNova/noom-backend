import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { getClientIp } from './client-ip';

function requestWith(headers: Record<string, string | string[]>, ip?: string): Request {
  return { headers, ip } as unknown as Request;
}

describe('getClientIp', () => {
  it('prefers x-real-ip, which the proxy sets explicitly', () => {
    const req = requestWith({
      'x-real-ip': '203.0.113.7',
      'x-forwarded-for': '198.51.100.1, 10.0.0.1',
    });
    expect(getClientIp(req)).toBe('203.0.113.7');
  });

  it('falls back to the first entry of x-forwarded-for', () => {
    const req = requestWith({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1, 10.0.0.2' });
    expect(getClientIp(req)).toBe('198.51.100.1');
  });

  it('ignores an empty header rather than returning a blank identifier', () => {
    // The proxy sets `x-forwarded-for` to '' when the incoming header is absent,
    // and a blank rate-limit key would put every caller in one bucket.
    const req = requestWith({ 'x-real-ip': '  ', 'x-forwarded-for': '' }, '192.0.2.9');
    expect(getClientIp(req)).toBe('192.0.2.9');
  });

  it('falls back to req.ip when no proxy headers are present', () => {
    expect(getClientIp(requestWith({}, '192.0.2.9'))).toBe('192.0.2.9');
  });

  it('returns "unknown" rather than undefined when nothing is available', () => {
    expect(getClientIp(requestWith({}))).toBe('unknown');
  });

  it('handles a repeated header by taking the first value', () => {
    const req = requestWith({ 'x-real-ip': ['203.0.113.7', '203.0.113.8'] });
    expect(getClientIp(req)).toBe('203.0.113.7');
  });
});
