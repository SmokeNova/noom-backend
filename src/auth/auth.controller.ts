import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { AUTH_BASE_PATH, AUTH_INSTANCE } from './auth.constants';
import type { Auth } from './auth.config';

/**
 * Hands the whole `/auth/*` subtree to Better Auth.
 *
 * Note the path: the browser calls `/api/auth/*` on the web origin, the Next.js
 * proxy strips `/api`, and this controller receives `/auth/*`. Better Auth's
 * `basePath` is this same post-proxy path — it is what its router matches
 * incoming requests against, so setting it to the public `/api/auth` 404s every
 * auth route. `AUTH_BASE_PATH` is the one definition both sides read.
 *
 * The body parser is disabled for this route in `bootstrap.ts` — Better Auth
 * reads the raw request stream and a consumed body hangs the handler.
 */
@Controller(AUTH_BASE_PATH)
export class AuthController {
  private readonly handler: ReturnType<typeof toNodeHandler>;

  constructor(@Inject(AUTH_INSTANCE) auth: Auth) {
    this.handler = toNodeHandler(auth);
  }

  @All('*path')
  handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.handler(req, res);
  }
}
