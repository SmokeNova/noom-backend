import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { Env } from '../../config/env.schema';

/**
 * Requires the `x-proxy-secret` header that the Next.js Route Handler adds
 * (§2.4.4). The API deployment stays publicly reachable, so this stops it being
 * called around the proxy.
 *
 * **Defence in depth, not the authorization model.** Real authorization lives in
 * `AuthGuard` and `VideoAccessGuard`; anyone holding this secret still cannot
 * read another user's video.
 *
 * `/health` and everything under it are exempt so the deploy pipeline and the
 * external keep-alive pinger (§2.3) work without holding the secret — neither
 * goes through the web app, and putting a shared secret into a third-party
 * cron service to ping a liveness endpoint would be a poor trade.
 */
@Injectable()
export class ProxyGuard implements CanActivate {
  private static readonly EXEMPT_PATHS = ['/health'];

  private readonly logger = new Logger(ProxyGuard.name);
  private readonly expected: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.expected = config.get('PROXY_SHARED_SECRET', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    // Unset means local development — validateEnv makes it mandatory in prod.
    if (!this.expected) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const path = req.path ?? req.url ?? '';
    if (ProxyGuard.EXEMPT_PATHS.some((exempt) => path.startsWith(exempt))) return true;

    const provided = req.headers['x-proxy-secret'];
    const value = Array.isArray(provided) ? provided[0] : provided;

    if (!value || !constantTimeEquals(value, this.expected)) {
      this.logger.warn(`Rejected non-proxied request to ${req.method} ${path}`);
      throw new ForbiddenException('This API is only reachable through the application proxy');
    }

    return true;
  }
}

/** Length-independent comparison — `timingSafeEqual` throws on a length mismatch. */
function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
