import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { ANON_ID_COOKIE } from '../common/cookies';
import { hashIp, resolveViewer } from './viewer-identity';

const SALT = 'a-salt-of-at-least-16-chars';

function requestWith(headers: Record<string, string | undefined> = {}) {
  return { headers, ip: '203.0.113.9' } as unknown as Request;
}

const response = () => ({ cookie: vi.fn() }) as unknown as Response;

describe('hashIp', () => {
  it('never contains the address itself', () => {
    const hash = hashIp('203.0.113.9', SALT);
    expect(hash).not.toContain('203.0.113');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is stable within a day, so repeat abuse from one address is visible', () => {
    const day = new Date('2026-08-04T01:00:00Z');
    const later = new Date('2026-08-04T23:00:00Z');
    expect(hashIp('203.0.113.9', SALT, day)).toBe(hashIp('203.0.113.9', SALT, later));
  });

  it('rotates the next day, so an old row cannot be matched to new traffic', () => {
    const today = new Date('2026-08-04T12:00:00Z');
    const tomorrow = new Date('2026-08-05T12:00:00Z');
    expect(hashIp('203.0.113.9', SALT, today)).not.toBe(hashIp('203.0.113.9', SALT, tomorrow));
  });

  it('separates two addresses on the same day', () => {
    const at = new Date('2026-08-04T12:00:00Z');
    expect(hashIp('203.0.113.9', SALT, at)).not.toBe(hashIp('203.0.113.10', SALT, at));
  });
});

describe('resolveViewer', () => {
  it('mints and sets an anon id when there is no cookie', () => {
    const res = response();
    const identity = resolveViewer(requestWith(), res, null, SALT, false);

    expect(identity.anonId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.cookie).toHaveBeenCalledWith(
      ANON_ID_COOKIE,
      identity.anonId,
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it('reuses the one already in the cookie, which is what makes a viewer unique', () => {
    const existing = '11111111-2222-4333-8444-555555555555';
    const res = response();

    const identity = resolveViewer(
      requestWith({ cookie: `${ANON_ID_COOKIE}=${existing}` }),
      res,
      null,
      SALT,
      false,
    );

    expect(identity.anonId).toBe(existing);
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('replaces a cookie value that is not a uuid', () => {
    // The value ends up in a `uuid` column; a hand-edited cookie would otherwise
    // reach Postgres as a cast error rather than as a rejected view.
    const res = response();
    const identity = resolveViewer(
      requestWith({ cookie: `${ANON_ID_COOKIE}=not-a-uuid` }),
      res,
      null,
      SALT,
      false,
    );

    expect(identity.anonId).not.toBe('not-a-uuid');
    expect(res.cookie).toHaveBeenCalled();
  });

  it('keeps the anon id for a signed-in viewer too', () => {
    // So that dedupe still works if they sign out halfway through watching.
    const identity = resolveViewer(requestWith(), response(), 'user_1', SALT, false);
    expect(identity.userId).toBe('user_1');
    expect(identity.anonId).toBeTruthy();
  });

  it('omits the ip hash entirely when no salt is configured', () => {
    // An unsalted hash of an IPv4 address is reversible by brute force in
    // seconds, so "no salt" has to mean "no hash", not "hash with nothing".
    const identity = resolveViewer(requestWith(), response(), null, undefined, false);
    expect(identity.ipHash).toBeNull();
  });

  it("reads the country from Cloudflare's header", () => {
    const identity = resolveViewer(
      requestWith({ 'cf-ipcountry': 'de' }),
      response(),
      null,
      SALT,
      false,
    );
    expect(identity.country).toBe('DE');
  });

  it("reads it from Vercel's header too, which is what the proxy actually forwards", () => {
    const identity = resolveViewer(
      requestWith({ 'x-vercel-ip-country': 'GB' }),
      response(),
      null,
      SALT,
      false,
    );
    expect(identity.country).toBe('GB');
  });

  it('is null when no edge set one, which is every local request', () => {
    expect(resolveViewer(requestWith(), response(), null, SALT, false).country).toBeNull();
  });

  it('rejects a country header that is not two letters', () => {
    const identity = resolveViewer(
      requestWith({ 'cf-ipcountry': 'XX1' }),
      response(),
      null,
      SALT,
      false,
    );
    expect(identity.country).toBeNull();
  });
});
