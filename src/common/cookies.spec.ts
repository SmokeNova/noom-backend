import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import {
  ANON_ID_COOKIE,
  cookieOptions,
  parseCookies,
  readCookie,
  videoPasswordCookieName,
} from './cookies';

const withHeader = (cookie?: string) => ({ headers: { cookie } }) as unknown as Request;

describe('parseCookies', () => {
  it('reads a single pair', () => {
    expect(parseCookies(withHeader('noom_anon=abc'))).toEqual({ noom_anon: 'abc' });
  });

  it('reads several, trimming the whitespace browsers insert', () => {
    expect(parseCookies(withHeader('a=1; b=2;   c=3'))).toEqual({ a: '1', b: '2', c: '3' });
  });

  it('percent-decodes values', () => {
    expect(parseCookies(withHeader('v=a%2Fb%3D'))).toEqual({ v: 'a/b=' });
  });

  it('keeps a value containing "=" whole — base64url padding survives', () => {
    // The password token is base64url of an HMAC, and a naive `split('=')`
    // would truncate one at its first padding character.
    expect(parseCookies(withHeader('vpw_x=abc=def=='))).toEqual({ vpw_x: 'abc=def==' });
  });

  it('keeps the first of a duplicated name, as browsers intend', () => {
    expect(parseCookies(withHeader('a=first; a=second'))).toEqual({ a: 'first' });
  });

  it('skips a malformed pair rather than throwing', () => {
    expect(parseCookies(withHeader('novalue; =empty; a=1'))).toEqual({ a: '1' });
  });

  it('survives an undecodable value instead of 500ing the request', () => {
    // A stray `%` is not valid percent-encoding, and some cookie in a browser
    // somewhere is always going to be a leftover from a previous deployment.
    expect(parseCookies(withHeader('a=100%'))).toEqual({ a: '100%' });
  });

  it('is empty with no header at all', () => {
    expect(parseCookies(withHeader(undefined))).toEqual({});
  });
});

describe('readCookie', () => {
  it('finds one by name', () => {
    expect(readCookie(withHeader(`${ANON_ID_COOKIE}=xyz`), ANON_ID_COOKIE)).toBe('xyz');
  });

  it('is undefined for one that is not there', () => {
    expect(readCookie(withHeader('a=1'), ANON_ID_COOKIE)).toBeUndefined();
  });
});

describe('cookie attributes', () => {
  it('are httpOnly and lax, so a watch link followed from Slack still carries them', () => {
    expect(cookieOptions(true, 60)).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 60_000,
    });
  });

  it('drop `secure` outside production, or localhost would silently discard them', () => {
    expect(cookieOptions(false, 60).secure).toBe(false);
  });
});

describe('videoPasswordCookieName', () => {
  it('is scoped per video, so one password never unlocks another', () => {
    expect(videoPasswordCookieName('abc')).toBe('vpw_abc');
    expect(videoPasswordCookieName('def')).not.toBe(videoPasswordCookieName('abc'));
  });
});
