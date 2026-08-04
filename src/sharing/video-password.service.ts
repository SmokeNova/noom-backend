import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { hashPassword, verifyPassword } from '../auth/password';
import { cookieOptions, readCookie, setCookie, videoPasswordCookieName } from '../common/cookies';
import type { Env } from '../config/env.schema';
import type { VideoRow } from '../videos/video.response';

/** How long a correct password buys, before it has to be typed again (§9.4). */
export const VIDEO_PASSWORD_TTL_SEC = 24 * 60 * 60;

/**
 * Password-protected videos: hashing the secret, and the cookie that remembers
 * someone got it right.
 *
 * Two separate mechanisms, and conflating them is the classic mistake:
 *
 *  - **The password itself is hashed with Argon2id**, the same function and the
 *    same parameters as an account password (`auth/password.ts`). It is a secret
 *    a human chose, so it is subject to the same offline-cracking threat and
 *    deserves the same memory-hard defence. Never bcrypt, never a bare SHA.
 *  - **The cookie is an HMAC, not the password.** It holds
 *    `hmac(videoId + '.' + passwordVersion)` — no part of the secret, nothing
 *    that survives a version bump, and nothing an attacker can precompute
 *    without the server key. Bumping `videos.password_version` invalidates every
 *    cookie already issued, which is what makes changing the password mean
 *    something to whoever already typed the old one.
 *
 * The key is derived from `BETTER_AUTH_SECRET` rather than being a variable of
 * its own. That is a deliberate trade: one fewer secret to provision and rotate,
 * at the cost of rotating the auth secret also invalidating password cookies —
 * which already signs everyone out, so nobody is surprised by the second effect
 * of an action that has the first.
 */
@Injectable()
export class VideoPasswordService {
  private readonly key: Buffer;
  private readonly secureCookies: boolean;

  constructor(config: ConfigService<Env, true>) {
    /**
     * Domain-separated so this key and any future one derived from the same
     * secret cannot be substituted for each other — a token minted for one
     * purpose must not verify for another.
     */
    this.key = createHmac('sha256', config.get('BETTER_AUTH_SECRET', { infer: true }))
      .update('noom:video-password:v1')
      .digest();
    this.secureCookies = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  hash(password: string): Promise<string> {
    return hashPassword(password);
  }

  verify(video: VideoRow, password: string): Promise<boolean> {
    if (!video.passwordHash) return Promise.resolve(false);
    return verifyPassword({ hash: video.passwordHash, password });
  }

  /** The value a correct password earns. Not the password, and not reversible. */
  tokenFor(videoId: string, passwordVersion: number): string {
    return createHmac('sha256', this.key)
      .update(`${videoId}.${passwordVersion}`)
      .digest('base64url');
  }

  /**
   * Whether the request already carries proof for this video at this version.
   *
   * Compared with `timingSafeEqual` on equal-length buffers. A `===` here would
   * leak how much of a forged token was right, one character at a time, which is
   * enough to forge the rest given enough attempts — and the attempts are not
   * rate limited, because reading a cookie is not an endpoint.
   */
  hasValidToken(req: Request, video: VideoRow): boolean {
    const presented = readCookie(req, videoPasswordCookieName(video.id));
    if (!presented) return false;

    const expected = this.tokenFor(video.id, video.passwordVersion);
    const a = Buffer.from(presented);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  grantCookie(res: Response, video: VideoRow): void {
    setCookie(
      res,
      videoPasswordCookieName(video.id),
      this.tokenFor(video.id, video.passwordVersion),
      cookieOptions(this.secureCookies, VIDEO_PASSWORD_TTL_SEC),
    );
  }
}
