export interface AuthEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

const BRAND = {
  background: '#f8f8fa',
  card: '#ffffff',
  foreground: '#14141a',
  muted: '#6b6b7b',
  border: '#e6e6ee',
  primary: '#5b4bff',
  primarySoft: '#efeeff',
} as const;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function shell({
  preview,
  heading,
  lead,
  content,
}: {
  preview: string;
  heading: string;
  lead: string;
  content: string;
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light only">
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;background:${BRAND.background};color:${BRAND.foreground};font-family:'Helvetica Neue',Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preview)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BRAND.background};">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <div style="width:34px;height:34px;border-radius:11px;background:${BRAND.primary};font-size:0;line-height:34px;text-align:center;">
                        <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#ffffff;vertical-align:middle;"></span>
                      </div>
                    </td>
                    <td style="padding-left:10px;font-size:21px;font-weight:800;letter-spacing:-0.6px;color:${BRAND.foreground};">Noom</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="background:${BRAND.card};border:1px solid ${BRAND.border};border-radius:24px;padding:42px 44px;box-shadow:0 12px 36px rgba(20,20,26,0.06);">
                <h1 style="margin:0 0 14px;font-size:30px;line-height:1.16;letter-spacing:-0.9px;text-align:center;color:${BRAND.foreground};">${escapeHtml(heading)}</h1>
                <p style="margin:0 auto 30px;max-width:430px;font-size:16px;line-height:1.65;text-align:center;color:${BRAND.muted};">${escapeHtml(lead)}</p>
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding:22px 20px 0;text-align:center;font-size:12px;line-height:1.6;color:${BRAND.muted};">
                Noom &middot; Record it once. Send the link.<br>
                This is an automated account-security email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function verificationOtpEmail(otp: string): AuthEmailTemplate {
  const safeOtp = escapeHtml(otp);
  const subject = `${otp} is your Noom verification code`;
  return {
    subject,
    html: shell({
      preview: `Your Noom verification code is ${otp}. It expires in 5 minutes.`,
      heading: 'Verify your email',
      lead: 'Enter this code in Noom to finish setting up your account.',
      content: `
                <div style="margin:0 auto 28px;padding:22px 18px;border:1px solid ${BRAND.border};border-radius:18px;background:${BRAND.primarySoft};text-align:center;">
                  <div style="margin-bottom:8px;font-size:11px;font-weight:700;letter-spacing:1.7px;text-transform:uppercase;color:${BRAND.primary};">Verification code</div>
                  <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',monospace;font-size:38px;line-height:1.2;font-weight:800;letter-spacing:9px;color:${BRAND.foreground};">${safeOtp}</div>
                </div>
                <p style="margin:0;font-size:14px;line-height:1.65;text-align:center;color:${BRAND.muted};">
                  This code expires in <strong style="color:${BRAND.foreground};">5 minutes</strong>. If you request another code, only the newest one will work.
                </p>
                <div style="height:1px;margin:30px 0 24px;background:${BRAND.border};"></div>
                <p style="margin:0;font-size:13px;line-height:1.65;text-align:center;color:${BRAND.muted};">
                  Didn&rsquo;t create a Noom account? You can safely ignore this email.
                </p>`,
    }),
    text: [
      'Verify your Noom email',
      '',
      `Your verification code is: ${otp}`,
      '',
      'This code expires in 5 minutes. If you request another code, only the newest one will work.',
      '',
      'If you did not create a Noom account, you can safely ignore this email.',
    ].join('\n'),
  };
}

export function passwordResetEmail(url: string): AuthEmailTemplate {
  const safeUrl = escapeHtml(url);
  return {
    subject: 'Reset your Noom password',
    html: shell({
      preview: 'Use this secure link to reset your Noom password.',
      heading: 'Reset your password',
      lead: 'We received a request to choose a new password for your Noom account.',
      content: `
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="center" style="padding-bottom:26px;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;border-radius:999px;background:${BRAND.primary};padding:15px 26px;font-size:15px;font-weight:700;line-height:1;color:#ffffff;text-decoration:none;">Choose a new password</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:14px;line-height:1.65;text-align:center;color:${BRAND.muted};">
                  This secure link expires in <strong style="color:${BRAND.foreground};">30 minutes</strong> and can only be used once.
                </p>
                <div style="height:1px;margin:30px 0 24px;background:${BRAND.border};"></div>
                <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:${BRAND.muted};">If the button does not work, copy and paste this address into your browser:</p>
                <p style="margin:0;overflow-wrap:anywhere;font-size:12px;line-height:1.6;color:${BRAND.primary};">${safeUrl}</p>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.65;color:${BRAND.muted};">
                  If you did not request a password reset, ignore this email. Your password has not changed.
                </p>`,
    }),
    text: [
      'Reset your Noom password',
      '',
      'Open this secure link to choose a new password:',
      url,
      '',
      'This link expires in 30 minutes and can only be used once.',
      '',
      'If you did not request a password reset, ignore this email. Your password has not changed.',
    ].join('\n'),
  };
}
