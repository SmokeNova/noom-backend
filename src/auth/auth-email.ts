import { createHmac } from 'node:crypto';
import type { Env } from '../config/env.schema';
import { RateLimitService } from '../ratelimit/ratelimit.service';

export type AuthEmailKind = 'verification' | 'password_reset';
export type AuthEmailEnv = Pick<
  Env,
  | 'NODE_ENV'
  | 'PUBLIC_ORIGIN'
  | 'BETTER_AUTH_SECRET'
  | 'AUTH_EMAIL_MODE'
  | 'RESEND_API_KEY'
  | 'AUTH_EMAIL_FROM'
>;

/** Better Auth runs at /auth behind the web app's /api/auth proxy. */
export function publicAuthUrl(rawUrl: string, publicOrigin: string): string {
  const url = new URL(rawUrl);
  const origin = new URL(publicOrigin);
  if (url.origin !== origin.origin || !url.pathname.startsWith('/auth/')) {
    throw new Error('Unexpected authentication email URL');
  }
  url.pathname = `/api${url.pathname}`;
  return url.toString();
}

export class AuthEmailSender {
  constructor(
    private readonly env: AuthEmailEnv,
    private readonly rateLimit: RateLimitService,
  ) {}

  async send(kind: AuthEmailKind, recipient: string, rawUrl: string): Promise<void> {
    const url = publicAuthUrl(rawUrl, this.env.PUBLIC_ORIGIN);
    const recipientKey = createHmac('sha256', this.env.BETTER_AUTH_SECRET)
      .update(recipient.trim().toLowerCase())
      .digest('hex');

    // Resend's free tier has 100 messages/day. A caller cannot exhaust it by
    // repeatedly requesting mail for one account, and the global budget leaves
    // some room for operator testing. The auth POST guard also limits by IP.
    if (!this.rateLimit.limit(`auth-email:${recipientKey}`, 3, 3600).success) return;
    if (!this.rateLimit.limit('auth-email:global', 80, 86400).success) return;

    if (this.env.AUTH_EMAIL_MODE === 'console') {
      if (this.env.NODE_ENV === 'production')
        throw new Error('Console auth email is disabled in production');
      // Local development only. Do not include the recipient in logs.
      console.info(`[local auth email: ${kind}] ${url}`);
      return;
    }

    if (!this.env.RESEND_API_KEY) throw new Error('Resend API key is missing');
    const subject = kind === 'verification' ? 'Verify your Noom email' : 'Reset your Noom password';
    const instruction = kind === 'verification' ? 'verify your email' : 'reset your password';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `Noom <${this.env.AUTH_EMAIL_FROM}>`,
        to: [recipient],
        subject,
        text: `Use this link to ${instruction}: ${url}\n\nIf you did not request this, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Never record the provider response: it can contain the recipient or URL.
      throw new Error(`Resend rejected an authentication email (${response.status})`);
    }
  }
}
