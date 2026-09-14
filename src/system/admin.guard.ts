import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { SessionUser } from '../auth/auth.service';
import type { Env } from '../config/env.schema';

/**
 * Guards the operator-only routes under `/system`.
 *
 * **User ids, not email addresses.** Existing accounts may still be unverified,
 * and an address can change later. A `user.id` is issued by us and cannot be
 * chosen at sign-up.
 *
 * Unset means nobody, and that is the right default: the routes are an
 * operational convenience, while the controls that keep the project free —
 * admission, the part ceiling, `HeadObject` verification, the reconcile's
 * automatic trip — all work with no operator configured at all.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly adminUserIds: ReadonlySet<string>;

  constructor(config: ConfigService<Env, true>) {
    const raw = config.get('ADMIN_USER_IDS', { infer: true }) ?? '';
    this.adminUserIds = new Set(
      raw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const user = Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined;

    if (!user || !this.adminUserIds.has(user.id)) {
      throw new ForbiddenException({
        error: 'admin_only',
        message: 'This endpoint is operator-only.',
      });
    }
    return true;
  }
}
