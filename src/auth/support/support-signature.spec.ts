import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySupportSignature } from './support-signature';

describe('Photon Fox request signatures', () => {
  it('binds the target, exact request body and time window to the signature', () => {
    const secret = 'ab'.repeat(32);
    const path = '/api/admin/v1/users/customer_1/impersonate';
    const body = Buffer.from('{"actorId":"operator"}');
    const timestamp = '1794050000';
    const now = Number(timestamp) * 1000;
    const nonce = 'e'.repeat(32);
    const digest = createHash('sha256').update(body).digest('hex');
    const signature = createHmac('sha256', Buffer.from(secret, 'hex'))
      .update(`POST\n${path}\n${timestamp}\n${nonce}\n${digest}`)
      .digest('hex');

    expect(verifySupportSignature(secret, path, body, timestamp, nonce, signature, now)).toBe(true);
    expect(
      verifySupportSignature(secret, path, body, timestamp, nonce, signature, now + 61_000),
    ).toBe(false);
    expect(
      verifySupportSignature(secret, path, body, timestamp, nonce, signature, now - 61_000),
    ).toBe(false);
    expect(verifySupportSignature(secret, path, body, timestamp, nonce, 'xx', now)).toBe(false);
    expect(
      verifySupportSignature(
        secret,
        path.replace('_1', '_2'),
        body,
        timestamp,
        nonce,
        signature,
        now,
      ),
    ).toBe(false);
    expect(
      verifySupportSignature(secret, path, Buffer.from('{}'), timestamp, nonce, signature, now),
    ).toBe(false);
  });
});
