import { describe, expect, it } from 'vitest';
import { QUOTAS } from '../common/constants/quotas';
import { MAX_PARTS, PART_SIZE, partCountFor, storageKeys } from './storage.constants';

const MIB = 1024 * 1024;

describe('PART_SIZE', () => {
  it('clears the 5 MiB minimum both R2 and Backblaze B2 enforce', () => {
    expect(PART_SIZE).toBeGreaterThanOrEqual(5 * MIB);
  });

  it('keeps the largest allowed video well inside the 10k part limit', () => {
    expect(partCountFor(QUOTAS.maxVideoBytes)).toBeLessThan(MAX_PARTS);
  });
});

describe('partCountFor', () => {
  it('is the ceiling of size over part size', () => {
    expect(partCountFor(PART_SIZE)).toBe(1);
    expect(partCountFor(PART_SIZE + 1)).toBe(2);
    expect(partCountFor(PART_SIZE * 3)).toBe(3);
    expect(partCountFor(PART_SIZE * 3 - 1)).toBe(3);
  });

  it('mints one part for a tiny or zero-byte declared size', () => {
    expect(partCountFor(0)).toBe(1);
    expect(partCountFor(1)).toBe(1);
  });

  it('bounds a 150 MB video at 19 parts', () => {
    // The per-video byte ceiling is parts x PART_SIZE, so this number is the
    // thing that makes the governor's cap structural (§2.6.3).
    expect(partCountFor(150 * MIB)).toBe(19);
    expect(partCountFor(150 * MIB) * PART_SIZE).toBeGreaterThanOrEqual(150 * MIB);
  });

  it('overshoots the declared size by less than one part', () => {
    for (const size of [1, MIB, 40 * MIB, 94 * MIB, QUOTAS.maxVideoBytes]) {
      const ceiling = partCountFor(size) * PART_SIZE;
      expect(ceiling - size).toBeLessThan(PART_SIZE);
    }
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejects %s', (size) => {
    expect(() => partCountFor(size)).toThrow(RangeError);
  });
});

describe('storageKeys', () => {
  const videoId = '7a3f2c8e-0000-4000-8000-000000000001';

  it('derives every key from a server-generated id only', () => {
    expect(storageKeys.video(videoId)).toBe(`videos/${videoId}/source.mp4`);
    expect(storageKeys.thumbnail(videoId)).toBe(`thumbs/${videoId}.jpg`);
    expect(storageKeys.avatar('user_123')).toBe('avatars/user_123.jpg');
  });

  it('never produces a key that escapes its prefix', () => {
    // Guards the §8.1 invariant. If a future refactor ever lets a user-supplied
    // string into a key, this is the test that should fail.
    for (const key of [
      storageKeys.video(videoId),
      storageKeys.thumbnail(videoId),
      storageKeys.avatar(videoId),
    ]) {
      expect(key).not.toContain('..');
      expect(key.startsWith('/')).toBe(false);
    }
  });
});
