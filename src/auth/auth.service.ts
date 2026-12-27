import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import type { Env } from '../config/env.schema';
import { AUTH_INSTANCE } from './auth.constants';
import type { Auth } from './auth.config';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified: boolean;
  supportSession?: { expiresAt: Date };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTH_INSTANCE) private readonly auth: Auth,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Resolves the session from the request cookies. Returns `null` rather than
   * throwing so `OptionalAuthGuard` can share one code path with `AuthGuard`.
   */
  async getSessionUser(headers: IncomingHttpHeaders): Promise<SessionUser | null> {
    const result = await this.auth.api.getSession({
      headers: fromNodeHeaders(headers),
    });

    if (!result?.user) return null;
    const supportSession = result.session?.supportGrantId
      ? { expiresAt: result.session.expiresAt }
      : undefined;
    if (
      supportSession &&
      (!this.config.get('NOOM_ADMIN_SECRET', { infer: true }) || !result.user.emailVerified)
    ) {
      return null;
    }

    return {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      image: result.user.image ?? null,
      emailVerified: result.user.emailVerified,
      ...(supportSession && { supportSession }),
    };
  }
}
