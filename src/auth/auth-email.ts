import { createHmac } from 'node:crypto';
import { Resend } from 'resend';
import type { Env } from '../config/env.schema';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import {
  passwordResetEmail,
  type AuthEmailTemplate,
  verificationOtpEmail,
} from './auth-email-template';

export type AuthEmailKind = 'verification_otp' | 'password_reset';
export type AuthEmailEnv = Pick<
  Env,
  'PUBLIC_ORIGIN' | 'BETTER_AUTH_SECRET' | 'RESEND_API_KEY' | 'AUTH_EMAIL_FROM'
>;
export type ResendEmailClient = Pick<Resend['emails'], 'send'>;

const RECIPIENT_REQUEST_LIMIT = 3;
const RECIPIENT_REQUEST_WINDOW_SEC = 60 * 60;
const GLOBAL_SEND_LIMIT = 80;
const GLOBAL_SEND_WINDOW_SEC = 24 * 60 * 60;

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
  private readonly client: ResendEmailClient;

  constructor(
    private readonly env: AuthEmailEnv,
    private readonly rateLimit: RateLimitService,
    client?: ResendEmailClient,
  ) {
    this.client = client ?? new Resend(env.RESEND_API_KEY).emails;
  }

  sendVerificationOtp(recipient: string, otp: string): Promise<void> {
    return this.send('verification_otp', recipient, otp, verificationOtpEmail(otp));
  }

  sendPasswordReset(recipient: string, rawUrl: string): Promise<void> {
    const url = publicAuthUrl(rawUrl, this.env.PUBLIC_ORIGIN);
    return this.send('password_reset', recipient, url, passwordResetEmail(url));
  }

  /**
   * Reserves a recipient-scoped request before Better Auth creates or rotates
   * the corresponding credential. Doing this in a before-hook is important:
   * silently dropping a fourth OTP after the plugin has rotated it would make
   * the last delivered code invalid without delivering its replacement.
   */
  reserveRequest(kind: AuthEmailKind, recipient: string): boolean {
    const recipientKey = this.digest(recipient.trim().toLowerCase());
    return this.rateLimit.limit(
      `auth-email-request:${kind}:${recipientKey}`,
      RECIPIENT_REQUEST_LIMIT,
      RECIPIENT_REQUEST_WINDOW_SEC,
    ).success;
  }

  private async send(
    kind: AuthEmailKind,
    recipient: string,
    eventValue: string,
    template: AuthEmailTemplate,
  ): Promise<void> {
    const normalisedRecipient = recipient.trim().toLowerCase();

    // Recipient budgets are reserved before token creation by the Better Auth
    // hook in auth.config.ts. This provider-level ceiling is the final cost
    // control and leaves 20 messages of headroom under Resend's 100/day tier.
    if (
      !this.rateLimit.limit('auth-email:global', GLOBAL_SEND_LIMIT, GLOBAL_SEND_WINDOW_SEC).success
    )
      return;

    const result = await this.client.send(
      {
        from: `Noom <${this.env.AUTH_EMAIL_FROM}>`,
        to: [normalisedRecipient],
        subject: template.subject,
        html: template.html,
        text: template.text,
        tags: [{ name: 'auth_type', value: kind }],
      },
      {
        // The HMAC keeps the recipient, OTP and reset token out of Resend's
        // idempotency header while making a retry of this exact event stable.
        idempotencyKey: `noom-auth-${this.digest(`${kind}\0${normalisedRecipient}\0${eventValue}`)}`,
      },
    );

    if (result.error) {
      // Never record the provider's message: it can echo a recipient or URL.
      const status = result.error.statusCode ?? 'unknown';
      throw new Error(`Resend rejected an authentication email (${status})`);
    }
  }

  private digest(value: string): string {
    return createHmac('sha256', this.env.BETTER_AUTH_SECRET).update(value).digest('hex');
  }
}
