import { hash as rawHash } from '@node-rs/argon2';
import { describe, expect, it } from 'vitest';
import {
  ARGON2_OPTIONS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  hashPassword,
  verifyPassword,
} from './password';

const PASSWORD = 'correct horse battery staple';

describe('password hashing', () => {
  it('never stores the plaintext', async () => {
    const stored = await hashPassword(PASSWORD);

    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain('horse');
  });

  it('produces an Argon2id PHC string carrying the configured parameters', async () => {
    const stored = await hashPassword(PASSWORD);

    // $argon2id$v=19$m=19456,t=2,p=1$<salt>$<digest>
    expect(stored).toMatch(/^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$[^$]+\$[^$]+$/);
    expect(stored).toContain(
      `m=${ARGON2_OPTIONS.memoryCost},t=${ARGON2_OPTIONS.timeCost},p=${ARGON2_OPTIONS.parallelism}`,
    );
  });

  it('salts each hash, so identical passwords do not collide', async () => {
    const [a, b] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);

    expect(a).not.toBe(b);
    // Both still verify — the salt travels inside the hash.
    await expect(verifyPassword({ hash: a, password: PASSWORD })).resolves.toBe(true);
    await expect(verifyPassword({ hash: b, password: PASSWORD })).resolves.toBe(true);
  });

  it('uses OWASP’s recommended Argon2id cost baseline', () => {
    // Guards against someone "optimising" these down to make tests faster.
    expect(ARGON2_OPTIONS.memoryCost).toBeGreaterThanOrEqual(19_456);
    expect(ARGON2_OPTIONS.timeCost).toBeGreaterThanOrEqual(2);
    expect(ARGON2_OPTIONS.parallelism).toBeGreaterThanOrEqual(1);
  });
});

describe('password verification', () => {
  it('accepts the right password and rejects a wrong one', async () => {
    const stored = await hashPassword(PASSWORD);

    await expect(verifyPassword({ hash: stored, password: PASSWORD })).resolves.toBe(true);
    await expect(
      verifyPassword({ hash: stored, password: 'wrong password entirely' }),
    ).resolves.toBe(false);
  });

  it('rejects a near-miss differing by one character', async () => {
    const stored = await hashPassword(PASSWORD);

    await expect(verifyPassword({ hash: stored, password: `${PASSWORD}!` })).resolves.toBe(false);
    await expect(verifyPassword({ hash: stored, password: PASSWORD.toUpperCase() })).resolves.toBe(
      false,
    );
  });

  /**
   * bcrypt silently truncates at 72 bytes, so two long passwords sharing a
   * prefix would be interchangeable. Argon2 has no such limit — this test is
   * what would fail loudly if anyone swapped the algorithm back.
   */
  it('considers the whole password, past the 72-byte mark bcrypt would truncate at', async () => {
    const prefix = 'x'.repeat(72);
    const stored = await hashPassword(`${prefix}-alpha`);

    await expect(verifyPassword({ hash: stored, password: `${prefix}-beta` })).resolves.toBe(false);
    await expect(verifyPassword({ hash: stored, password: `${prefix}-alpha` })).resolves.toBe(true);
  });

  it('handles a password at the configured maximum length', async () => {
    const long = 'p'.repeat(PASSWORD_MAX_LENGTH);
    const stored = await hashPassword(long);

    await expect(verifyPassword({ hash: stored, password: long })).resolves.toBe(true);
  });

  /**
   * The reason `verifyPassword` passes no options: parameters come from the
   * stored hash. Without that, raising the cost constants would lock out every
   * existing user — a migration with no rollback, since we cannot recompute a
   * hash we have no plaintext for.
   */
  it('still verifies hashes written under weaker parameters', async () => {
    const legacy = await rawHash(PASSWORD, {
      ...ARGON2_OPTIONS,
      memoryCost: 8192,
      timeCost: 1,
    });

    expect(legacy).toContain('m=8192,t=1');
    await expect(verifyPassword({ hash: legacy, password: PASSWORD })).resolves.toBe(true);
    await expect(verifyPassword({ hash: legacy, password: 'nope' })).resolves.toBe(false);
  });

  it.each([
    ['an empty stored hash', ''],
    ['a plaintext value from a bad migration', 'hunter2'],
    ['a truncated PHC string', '$argon2id$v=19$m=19456,t=2,p=1$'],
    ['a bcrypt hash from another system', '$2b$12$abcdefghijklmnopqrstuv'],
  ])('returns false rather than throwing on %s', async (_label, stored) => {
    await expect(verifyPassword({ hash: stored, password: PASSWORD })).resolves.toBe(false);
  });
});

describe('password policy', () => {
  it('sets a length-first policy with room for passphrases', () => {
    expect(PASSWORD_MIN_LENGTH).toBeGreaterThanOrEqual(8); // NIST SP 800-63B floor
    expect(PASSWORD_MAX_LENGTH).toBeGreaterThanOrEqual(64);
    expect(PASSWORD_MIN_LENGTH).toBeLessThan(PASSWORD_MAX_LENGTH);
  });
});
