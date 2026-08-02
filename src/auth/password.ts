import { type Algorithm, hash, verify } from '@node-rs/argon2';

/**
 * `Algorithm.Argon2id`, written as its literal value.
 *
 * `@node-rs/argon2` declares `Algorithm` as an ambient `const enum`, which
 * `isolatedModules` forbids reading as a value. The cast is not taken on trust:
 * `password.spec.ts` asserts the emitted hash begins with `$argon2id$`, so
 * picking the wrong variant fails the suite rather than silently downgrading us
 * to Argon2d.
 */
const ARGON2ID = 2 as Algorithm;

/**
 * Password storage for the email + password sign-in path.
 *
 * The rule this file exists to enforce: a password is **hashed**, never
 * encrypted. Encryption is reversible by design — holding the key means holding
 * every password — so it is the wrong tool. We store a one-way digest produced
 * by a deliberately slow, memory-hard KDF, and "checking" a password means
 * hashing the attempt and comparing digests. Nothing here can recover a
 * password, which is the point: a database leak must not become a password
 * leak.
 *
 * Algorithm: **Argon2id**, the OWASP Password Storage Cheat Sheet's first
 * choice. It is the hybrid variant — Argon2i's resistance to side-channel
 * attacks plus Argon2d's resistance to GPU/ASIC cracking rigs.
 *
 * Two properties come free from the library and are worth knowing about:
 *
 *  - **Salt.** A fresh 16-byte random salt is generated per hash and embedded
 *    in the output, so two users who pick the same password still get different
 *    digests. That is what makes precomputed rainbow tables useless.
 *  - **Self-describing output.** The result is a PHC string carrying the
 *    algorithm, version, parameters and salt:
 *    `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<digest>`. Because `verify` reads
 *    the parameters back out of the stored hash, raising the cost constants
 *    below stays backwards compatible — old hashes keep verifying, and only new
 *    ones use the stronger settings.
 */

/**
 * OWASP's recommended Argon2id baseline: 19 MiB of memory, 2 iterations, 1
 * degree of parallelism.
 *
 * Memory cost is the load-bearing parameter — it is what makes parallel cracking
 * expensive, because an attacker needs 19 MiB *per guess in flight*. Measured at
 * ~30 ms per hash on the dev machine, which is the intended shape: unnoticeable
 * on a single login, ruinous across a stolen database.
 *
 * The hosting budget these have to fit is a Render free instance: **512 MB and
 * 0.1 CPU**, shared by the whole long-lived process rather than handed fresh to
 * one invocation. Two consequences, neither of which the defaults breach:
 *
 *  - Memory is charged *per hash in flight*, so 19 MiB is a per-concurrent-login
 *    cost, not a fixed one. Sign-in is rate-limited (§14.2), which is what keeps
 *    that number bounded — the limiter is a memory control here, not only an
 *    anti-guessing one.
 *  - 0.1 CPU means the ~30 ms measured on the dev machine is a floor, not a
 *    prediction. Argon2id is deliberately CPU-bound, so measure on the instance
 *    before assuming there is headroom.
 *
 * Raise `memoryCost` before `timeCost` if you ever want a stronger setting —
 * but on 512 MB, check the concurrency arithmetic above first.
 */
export const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456, // KiB — 19 MiB
  timeCost: 2, // iterations
  parallelism: 1, // lanes
  outputLen: 32, // bytes of digest
} as const;

/**
 * Minimum 12 characters. NIST SP 800-63B puts the floor at 8 and explicitly
 * favours length over composition rules ("must contain a symbol" and friends
 * push people towards `Password1!`, which is worse than a long passphrase).
 * 12 is the practical middle.
 *
 * The maximum exists only to stop someone posting a megabyte and making us
 * Argon2 it — note that Argon2 has no meaningful input-length ceiling of its
 * own, unlike bcrypt, which silently truncates at 72 bytes and would quietly
 * ignore everything a user typed past that point.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Hashes a plaintext password into a self-describing Argon2id PHC string. */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/**
 * Verifies a password against a stored hash.
 *
 * Returns `false` rather than throwing when the stored value is missing or
 * malformed — `@node-rs/argon2` throws on an unparseable PHC string, and a row
 * corrupted by a bad migration should read as "wrong password", not as a 500
 * that tells an attacker they found something interesting.
 *
 * The digest comparison inside Argon2 is constant-time, so this does not leak
 * how much of the password was correct.
 */
export async function verifyPassword({
  hash: storedHash,
  password,
}: {
  hash: string;
  password: string;
}): Promise<boolean> {
  if (!storedHash) return false;

  try {
    // Deliberately no options: the cost parameters and salt are read back out
    // of the stored PHC string. Passing today's constants here would break
    // verification of hashes written under any earlier setting.
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}
