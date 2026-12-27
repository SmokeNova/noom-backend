import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomBytes } from 'node:crypto';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import type { Env } from '../../config/env.schema';
import { DRIZZLE, type Database } from '../../db/database.module';
import { session, supportGrant, user } from '../../db/schema';
import { sha256, SUPPORT_LINK_SECONDS } from './support-signature';

@Injectable()
export class SupportSignInService {
  private readonly logger = new Logger(SupportSignInService.name);
  readonly secret: string | undefined;
  private readonly adminIds: ReadonlySet<string>;
  private readonly retentionDays: number;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    config: ConfigService<Env, true>,
  ) {
    this.secret = config.get('NOOM_ADMIN_SECRET', { infer: true });
    this.retentionDays = config.get('RETENTION_DAYS', { infer: true });
    this.adminIds = new Set(
      (config.get('ADMIN_USER_IDS', { infer: true }) ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    );
  }

  async eligible(userId: string): Promise<boolean> {
    if (this.adminIds.has(userId)) return false;
    const [account] = await this.db
      .select({ verified: user.emailVerified })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    return account?.verified === true;
  }

  async issue(userId: string, actorId: string, nonce: string) {
    const code = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SUPPORT_LINK_SECONDS * 1000);
    const [grant] = await this.db
      .insert(supportGrant)
      .values({ userId, actorId, nonce, codeHash: sha256(code), expiresAt })
      .onConflictDoNothing({ target: supportGrant.nonce })
      .returning({ id: supportGrant.id });
    if (!grant) return null;

    this.logger.log({ event: 'support_link_issued', grantId: grant.id, actorId, userId });
    return { grantId: grant.id, code, expiresAt };
  }

  async claim(code: string) {
    // Postgres rechecks the predicate after waiting for a concurrent update.
    const [grant] = await this.db
      .update(supportGrant)
      .set({ claimedAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(supportGrant.codeHash, sha256(code)),
          isNull(supportGrant.claimedAt),
          sql`${supportGrant.expiresAt} > clock_timestamp()`,
        ),
      )
      .returning({
        id: supportGrant.id,
        userId: supportGrant.userId,
        actorId: supportGrant.actorId,
      });
    return grant;
  }

  async started(grant: { id: string; userId: string; actorId: string }) {
    await this.db
      .update(supportGrant)
      .set({ startedAt: new Date() })
      .where(eq(supportGrant.id, grant.id));
    this.logger.log({
      event: 'support_session_started',
      grantId: grant.id,
      actorId: grant.actorId,
      userId: grant.userId,
    });
  }

  async exit(sessionId: string, grantId: string) {
    const result = await this.db.transaction(async (tx) => {
      const [removed] = await tx
        .delete(session)
        .where(and(eq(session.id, sessionId), eq(session.supportGrantId, grantId)))
        .returning({ userId: session.userId });
      if (!removed) return;
      const [grant] = await tx
        .update(supportGrant)
        .set({ exitedAt: new Date() })
        .where(eq(supportGrant.id, grantId))
        .returning({ actorId: supportGrant.actorId });
      return { userId: removed.userId, actorId: grant?.actorId };
    });
    if (result) this.logger.log({ event: 'support_session_exited', grantId, ...result });
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async prune() {
    const before = new Date(Date.now() - this.retentionDays * 86_400_000);
    await this.db.delete(supportGrant).where(lt(supportGrant.issuedAt, before));
  }
}
