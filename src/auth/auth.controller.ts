import { All, Controller, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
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

  @Post('support/redeem')
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 12, windowSec: 60, scope: 'ip' })
  redeemSupportLink(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.handler(req, res);
  }

  /**
   * Every write — `sign-in/email`, `sign-up/email`, `sign-out` — held to
   * §14.2's budget of **10 per 10 minutes per IP**.
   *
   * This is the route that needs it. `/auth/sign-in/email` is an online
   * password-guessing target in a way an OAuth redirect never was, and it is
   * also the one endpoint that spends 19 MiB of a 512 MB instance per attempt
   * (see `password.ts`), so the limiter is a memory control here as much as an
   * anti-guessing one. Better Auth's own limiter (20/60 s) stays on underneath
   * as a coarser backstop.
   *
   * **This handler must stay declared above the `@All` one below.** Nest
   * registers routes in method-declaration order and Express matches the first
   * registration, so a POST lands here and every other method falls through to
   * the catch-all. Reversing the two would silently drop the limit — auth would
   * keep working, which is exactly why the e2e suite asserts that a POST gets
   * limited and a GET does not.
   *
   * Reads are deliberately unlimited: `get-session` is a cookie lookup with no
   * hashing behind it, and the web app resolves the session on every server
   * render of a protected page.
   */
  @Post('*path')
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 10, windowSec: 600, scope: 'ip' })
  handleWrite(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.handler(req, res);
  }

  @All('*path')
  handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.handler(req, res);
  }
}
