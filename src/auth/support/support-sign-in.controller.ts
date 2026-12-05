import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { RateLimit } from '../../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../../ratelimit/ratelimit.guard';
import { ADMIN_SUPPORT_PATH, verifySupportSignature } from './support-signature';
import { SupportSignInService } from './support-sign-in.service';

const issueBody = z.strictObject({ actorId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/) });

@Controller('admin/v1/users')
export class SupportSignInController {
  constructor(private readonly support: SupportSignInService) {}

  @Post(':userId/impersonate')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 30, windowSec: 60, scope: 'ip' })
  async issue(@Req() req: Request, @Param('userId') userId: string) {
    if (!this.support.secret) throw new NotFoundException();

    const raw: unknown = req.body;
    const nonce = req.get('x-admin-nonce');
    if (
      !Buffer.isBuffer(raw) ||
      !ADMIN_SUPPORT_PATH.test(req.originalUrl) ||
      !nonce ||
      !verifySupportSignature(
        this.support.secret,
        `/api${req.originalUrl}`,
        raw,
        req.get('x-admin-timestamp'),
        nonce,
        req.get('x-admin-signature'),
        Date.now(),
      )
    ) {
      throw new ForbiddenException({ error: 'invalid_admin_signature' });
    }

    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException({ error: 'invalid_support_request' });
    }
    const parsed = issueBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: 'invalid_support_request' });

    if (!(await this.support.eligible(userId))) {
      throw new NotFoundException({ error: 'support_target_unavailable' });
    }
    const grant = await this.support.issue(userId, parsed.data.actorId, nonce);
    if (!grant) throw new ConflictException({ error: 'admin_request_replayed' });
    return grant;
  }
}
