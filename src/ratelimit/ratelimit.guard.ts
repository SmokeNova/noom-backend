import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { getClientIp } from '../common/client-ip';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { SessionUser } from '../auth/auth.service';
import { RATE_LIMIT_KEY, type RateLimitOptions } from './ratelimit.decorator';
import { RateLimitService } from './ratelimit.service';

/**
 * Reads `@RateLimit({...})` off the handler and enforces it.
 *
 * Ordering matters: put this **after** an auth guard in `@UseGuards(...)` if the
 * scope is `'user'`, otherwise `req.user` is not populated yet and every
 * signed-in caller silently gets limited by IP instead.
 *
 * Synchronous, because the limiter is in-process now (§14.2). Nothing here can
 * block on the network.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!options) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const identifier = this.identifierFor(req, options, context);

    const result = this.rateLimit.limit(identifier, options.limit, options.windowSec);

    const res = http.getResponse<Response>();
    res.setHeader('X-RateLimit-Limit', result.limit);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, result.remaining));
    res.setHeader('X-RateLimit-Reset', Math.ceil(result.reset / 1000));

    if (!result.success) {
      const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
      res.setHeader('Retry-After', retryAfter);
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, error: 'rate_limited', retryAfter },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private identifierFor(
    req: Request,
    options: RateLimitOptions,
    context: ExecutionContext,
  ): string {
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const scope = options.scope ?? 'user';
    const ip = getClientIp(req);
    const user = Reflect.get(req, REQUEST_USER_KEY) as SessionUser | undefined;

    const resourceOf = () => {
      const params = req.params as Record<string, string | undefined>;
      return params[options.resourceParam ?? 'id'] ?? 'none';
    };

    switch (scope) {
      case 'ip':
        return `${route}:ip:${ip}`;
      case 'ip+resource':
        return `${route}:ip:${ip}:res:${resourceOf()}`;
      case 'user+resource':
        // Same anonymous fallback as `'user'`, so a route that is guarded today
        // and optional-auth tomorrow does not silently share one bucket.
        return user
          ? `${route}:user:${user.id}:res:${resourceOf()}`
          : `${route}:ip:${ip}:res:${resourceOf()}`;
      case 'user':
      default:
        // Anonymous callers fall back to IP rather than sharing one bucket.
        return user ? `${route}:user:${user.id}` : `${route}:ip:${ip}`;
    }
  }
}
