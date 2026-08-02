import { Inject, Injectable } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { AUTH_INSTANCE } from './auth.constants';
import type { Auth } from './auth.config';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified: boolean;
}

@Injectable()
export class AuthService {
  constructor(@Inject(AUTH_INSTANCE) private readonly auth: Auth) {}

  /**
   * Resolves the session from the request cookies. Returns `null` rather than
   * throwing so `OptionalAuthGuard` can share one code path with `AuthGuard`.
   */
  async getSessionUser(headers: IncomingHttpHeaders): Promise<SessionUser | null> {
    const result = await this.auth.api.getSession({
      headers: fromNodeHeaders(headers),
    });

    if (!result?.user) return null;

    return {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      image: result.user.image ?? null,
      emailVerified: result.user.emailVerified,
    };
  }
}
