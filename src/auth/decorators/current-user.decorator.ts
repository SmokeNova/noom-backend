import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../auth.constants';
import type { SessionUser } from '../auth.service';

/**
 * `@CurrentUser() user: SessionUser` behind `AuthGuard`, or
 * `@CurrentUser() user: SessionUser | undefined` behind `OptionalAuthGuard`.
 *
 * Returns `undefined` if no guard ran — the type says otherwise, so pair this
 * with a guard on every route that uses it.
 */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined;
});
