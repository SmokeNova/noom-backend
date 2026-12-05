import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth.service';
import { enforceSupportReadOnly } from '../support/support-session';
import { REQUEST_USER_KEY } from '../auth.constants';

/**
 * Resolves the session from the cookie, attaches `req.user`, and 401s if there
 * isn't one. Use on anything that acts as a specific person.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = await this.authService.getSessionUser(req.headers);

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    enforceSupportReadOnly(req, user);
    Reflect.set(req, REQUEST_USER_KEY, user);
    return true;
  }
}
