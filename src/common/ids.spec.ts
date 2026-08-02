import { describe, expect, it } from 'vitest';
import { SLUG_LENGTH, generateAnonId, generateSlug, randomId } from './ids';

const URL_SAFE = /^[A-Za-z0-9_-]+$/;

describe('randomId', () => {
  it('returns the requested length', () => {
    for (const length of [1, 8, 22, 64]) {
      expect(randomId(length)).toHaveLength(length);
    }
  });

  it('only uses url-safe characters', () => {
    // 500 samples is ~11k characters — enough to hit every alphabet slot.
    for (let i = 0; i < 500; i += 1) {
      expect(randomId(22)).toMatch(URL_SAFE);
    }
  });

  it.each([0, -1, 1.5, NaN])('rejects a length of %s', (length) => {
    expect(() => randomId(length)).toThrow(RangeError);
  });
});

describe('generateSlug', () => {
  it('is 22 url-safe characters', () => {
    const slug = generateSlug();
    expect(slug).toHaveLength(SLUG_LENGTH);
    expect(slug).toMatch(URL_SAFE);
  });

  it('does not collide across 10k draws', () => {
    // Not a proof of uniqueness — a guard against an accidentally seeded or
    // truncated generator, which is the realistic failure mode here.
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i += 1) seen.add(generateSlug());
    expect(seen.size).toBe(10_000);
  });
});

describe('generateAnonId', () => {
  it('returns a uuid', () => {
    expect(generateAnonId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
