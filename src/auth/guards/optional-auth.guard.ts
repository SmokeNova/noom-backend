import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth.service';
import { enforceSupportReadOnly } from '../support/support-session';
import { REQUEST_USER_KEY } from '../auth.constants';

/**
 * Resolves the session if there is one. Anonymous viewers are
 * valid on link videos; a session still identifies the owner and attributes views.
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = await this.authService.getSessionUser(req.headers);
    enforceSupportReadOnly(req, user);
    Reflect.set(req, REQUEST_USER_KEY, user ?? undefined);
    return true;
  }
}
