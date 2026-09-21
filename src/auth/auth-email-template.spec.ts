import { describe, expect, it } from 'vitest';
import { passwordResetEmail, verificationOtpEmail } from './auth-email-template';

describe('authentication email templates', () => {
  it('provides matching HTML and plain-text OTP content', () => {
    const email = verificationOtpEmail('654321');

    expect(email.subject).toContain('654321');
    expect(email.html).toContain('654321');
    expect(email.html).toContain('only the newest one will work');
    expect(email.text).toContain('654321');
    expect(email.text).toContain('5 minutes');
  });

  it('escapes reset URLs before placing them in HTML', () => {
    const email = passwordResetEmail('https://example.com/reset?token=a&next="unsafe"');

    expect(email.html).toContain('token=a&amp;next=&quot;unsafe&quot;');
    expect(email.html).not.toContain('next="unsafe"');
    expect(email.html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(email.text).toContain('https://example.com/reset?token=a&next="unsafe"');
  });
});
