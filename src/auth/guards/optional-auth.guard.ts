import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth.service';
import { REQUEST_USER_KEY } from '../auth.constants';

/**
 * Resolves the session if there is one and never rejects. Used on watch pages
 * and comment reads, where an anonymous viewer is a first-class case but a
 * signed-in one should still be recognised (for `restricted` access and for
 * attributing views).
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = await this.authService.getSessionUser(req.headers);
    Reflect.set(req, REQUEST_USER_KEY, user ?? undefined);
    return true;
  }
}
