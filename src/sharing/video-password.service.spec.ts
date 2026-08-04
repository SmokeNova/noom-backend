import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { videoRow } from '../../test/fixtures';
import type { Env } from '../config/env.schema';
import { hashPassword } from '../auth/password';
import { VIDEO_PASSWORD_TTL_SEC, VideoPasswordService } from './video-password.service';

function build(secret = 'a-secret-at-least-32-characters-long!!') {
  const config = {
    get: vi.fn((key: string) => (key === 'BETTER_AUTH_SECRET' ? secret : 'test')),
  } as unknown as ConfigService<Env, true>;

  return new VideoPasswordService(config);
}

const requestWith = (cookie?: string) => ({ headers: { cookie } }) as unknown as Request;

describe('VideoPasswordService', () => {
  describe('the token', () => {
    it('is stable for the same video and version', () => {
      const service = build();
      expect(service.tokenFor('video-1', 0)).toBe(service.tokenFor('video-1', 0));
    });

    it('changes when the version is bumped — which is how a password is revoked', () => {
      const service = build();
      expect(service.tokenFor('video-1', 1)).not.toBe(service.tokenFor('video-1', 0));
    });

    it('differs per video, so one unlocked video does not unlock another', () => {
      const service = build();
      expect(service.tokenFor('video-2', 0)).not.toBe(service.tokenFor('video-1', 0));
    });

    it('differs under a different server secret', () => {
      const a = build('secret-number-one-at-least-32-chars!!!');
      const b = build('secret-number-two-at-least-32-chars!!!');
      expect(a.tokenFor('video-1', 0)).not.toBe(b.tokenFor('video-1', 0));
    });

    it('contains nothing derivable back to the password', async () => {
      // It is an HMAC over the id and version only; the password is not an input.
      const service = build();
      const video = videoRow({ passwordHash: await hashPassword('correct horse battery') });
      expect(service.tokenFor(video.id, video.passwordVersion)).not.toContain('correct');
    });
  });

  describe('hasValidToken', () => {
    it('accepts the cookie it just minted', () => {
      const service = build();
      const video = videoRow({ passwordHash: '$argon2id$…' });
      const token = service.tokenFor(video.id, video.passwordVersion);

      expect(service.hasValidToken(requestWith(`vpw_${video.id}=${token}`), video)).toBe(true);
    });

    it('rejects a cookie minted for the previous version', () => {
      const service = build();
      const video = videoRow({ passwordHash: '$argon2id$…', passwordVersion: 1 });
      const stale = service.tokenFor(video.id, 0);

      expect(service.hasValidToken(requestWith(`vpw_${video.id}=${stale}`), video)).toBe(false);
    });

    it('rejects a cookie minted for another video', () => {
      const service = build();
      const video = videoRow();
      const other = service.tokenFor('some-other-video', 0);

      expect(service.hasValidToken(requestWith(`vpw_${video.id}=${other}`), video)).toBe(false);
    });

    it('rejects a token of the wrong length without comparing it', () => {
      // `timingSafeEqual` throws on mismatched lengths, so the length check has
      // to come first — and a spec is the only thing that keeps it there.
      const service = build();
      const video = videoRow();
      expect(service.hasValidToken(requestWith(`vpw_${video.id}=short`), video)).toBe(false);
    });

    it('rejects when there is no cookie at all', () => {
      expect(build().hasValidToken(requestWith(undefined), videoRow())).toBe(false);
    });
  });

  describe('verify', () => {
    it('accepts the right password against a stored Argon2id hash', async () => {
      const service = build();
      const video = videoRow({ passwordHash: await hashPassword('open sesame please') });

      await expect(service.verify(video, 'open sesame please')).resolves.toBe(true);
    });

    it('rejects the wrong one', async () => {
      const service = build();
      const video = videoRow({ passwordHash: await hashPassword('open sesame please') });

      await expect(service.verify(video, 'open sesame pleas')).resolves.toBe(false);
    });

    it('rejects everything on a video that has no password', async () => {
      await expect(build().verify(videoRow(), 'anything')).resolves.toBe(false);
    });
  });

  describe('grantCookie', () => {
    it('sets an httpOnly 24-hour cookie named for the video', () => {
      const service = build();
      const video = videoRow({ passwordHash: '$argon2id$…' });
      const res = { cookie: vi.fn() } as unknown as Response;

      service.grantCookie(res, video);

      expect(res.cookie).toHaveBeenCalledWith(
        `vpw_${video.id}`,
        service.tokenFor(video.id, video.passwordVersion),
        expect.objectContaining({ httpOnly: true, maxAge: VIDEO_PASSWORD_TTL_SEC * 1000 }),
      );
    });
  });
});
