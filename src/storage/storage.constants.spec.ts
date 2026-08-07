import { describe, expect, it } from 'vitest';
import { QUOTAS } from '../common/constants/quotas';
import {
  avatarExtensionFor,
  isAvatarKeyFor,
  MAX_PARTS,
  PART_SIZE,
  partCountFor,
  partSizeFor,
  storageKeys,
  videoExtensionFor,
} from './storage.constants';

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

describe('partSizeFor', () => {
  /**
   * These sizes are signed into each part URL, and B2 rejects a body of any
   * other length (§2.6.3). So this function is not a convenience — if it and the
   * client's slicing ever disagree by a byte, every upload fails with a 403 that
   * looks like a credentials problem.
   */
  it('sums to exactly the declared size', () => {
    for (const size of [1, MIB, PART_SIZE, PART_SIZE + 1, 94 * MIB, QUOTAS.maxVideoBytes]) {
      const total = Array.from({ length: partCountFor(size) }, (_, i) =>
        partSizeFor(size, i + 1),
      ).reduce((a, b) => a + b, 0);

      expect(total).toBe(size);
    }
  });

  it('makes every part a full part except the last', () => {
    const size = PART_SIZE * 2 + 1234;
    expect(partSizeFor(size, 1)).toBe(PART_SIZE);
    expect(partSizeFor(size, 2)).toBe(PART_SIZE);
    expect(partSizeFor(size, 3)).toBe(1234);
  });

  it('gives a single short part when the whole video fits in one', () => {
    expect(partSizeFor(1024, 1)).toBe(1024);
  });

  it.each([0, -1, 4, 1.5])('rejects part number %s of a two-part upload', (partNumber) => {
    expect(() => partSizeFor(PART_SIZE + 1, partNumber)).toThrow(RangeError);
  });
});

describe('videoExtensionFor', () => {
  it('accepts the two containers MediaRecorder produces, with codec parameters', () => {
    expect(videoExtensionFor('video/mp4;codecs=avc1.42E01E,mp4a.40.2')).toBe('mp4');
    expect(videoExtensionFor('video/webm;codecs=vp9,opus')).toBe('webm');
    expect(videoExtensionFor('VIDEO/MP4')).toBe('mp4');
  });

  it('refuses anything else rather than guessing', () => {
    // The value ends up as a stored Content-Type and in an object key, so an
    // allow-list is the point — a parse that fell back to "mp4" would put an
    // attacker-chosen string one step from a response header.
    expect(videoExtensionFor('text/html')).toBeNull();
    expect(videoExtensionFor('video/quicktime')).toBeNull();
    expect(videoExtensionFor('')).toBeNull();
  });
});

describe('storageKeys', () => {
  const videoId = '7a3f2c8e-0000-4000-8000-000000000001';

  it('derives every key from a server-generated id only', () => {
    expect(storageKeys.video(videoId, 'mp4')).toBe(`videos/${videoId}/source.mp4`);
    expect(storageKeys.video(videoId, 'webm')).toBe(`videos/${videoId}/source.webm`);
    expect(storageKeys.thumbnail(videoId)).toBe(`thumbs/${videoId}.jpg`);
    expect(storageKeys.avatar('user_123', videoId, 'jpg')).toBe(`avatars/user_123/${videoId}.jpg`);
  });

  it('never produces a key that escapes its prefix', () => {
    // Guards the §8.1 invariant. If a future refactor ever lets a user-supplied
    // string into a key, this is the test that should fail.
    for (const key of [
      storageKeys.video(videoId, 'mp4'),
      storageKeys.thumbnail(videoId),
      storageKeys.avatar('user_123', videoId, 'png'),
    ]) {
      expect(key).not.toContain('..');
      expect(key.startsWith('/')).toBe(false);
    }
  });
});

describe('avatarExtensionFor', () => {
  it('maps the allowed image types and refuses everything else', () => {
    expect(avatarExtensionFor('image/jpeg')).toBe('jpg');
    expect(avatarExtensionFor('image/png')).toBe('png');
    expect(avatarExtensionFor('image/webp')).toBe('webp');
    expect(avatarExtensionFor('image/svg+xml')).toBeNull();
    expect(avatarExtensionFor('text/html')).toBeNull();
    expect(avatarExtensionFor('image/gif')).toBeNull();
  });
});

/**
 * The check that stands between "the client tells us which object is its
 * avatar" and "the client can name any object in the bucket and be handed a
 * presigned GET on it". Every case below is a way that could have gone wrong.
 */
describe('isAvatarKeyFor', () => {
  const uuid = '7a3f2c8e-0000-4000-8000-000000000001';

  it('accepts a key this user’s own upload could have produced', () => {
    for (const ext of ['jpg', 'png', 'webp']) {
      expect(isAvatarKeyFor('user_1', `avatars/user_1/${uuid}.${ext}`)).toBe(true);
    }
  });

  it('refuses another account’s avatar', () => {
    expect(isAvatarKeyFor('user_1', `avatars/user_2/${uuid}.jpg`)).toBe(false);
  });

  it('refuses anything outside the avatar prefix', () => {
    expect(isAvatarKeyFor('user_1', `videos/${uuid}/source.mp4`)).toBe(false);
    expect(isAvatarKeyFor('user_1', `thumbs/${uuid}.jpg`)).toBe(false);
  });

  it('refuses traversal, extra segments and a bare prefix', () => {
    expect(isAvatarKeyFor('user_1', `avatars/user_1/../user_2/${uuid}.jpg`)).toBe(false);
    expect(isAvatarKeyFor('user_1', `avatars/user_1/${uuid}.jpg/x`)).toBe(false);
    expect(isAvatarKeyFor('user_1', 'avatars/user_1/')).toBe(false);
    expect(isAvatarKeyFor('user_1', '')).toBe(false);
  });

  it('refuses an object name that is not a uuid with an allowed extension', () => {
    expect(isAvatarKeyFor('user_1', 'avatars/user_1/anything.jpg')).toBe(false);
    expect(isAvatarKeyFor('user_1', `avatars/user_1/${uuid}.svg`)).toBe(false);
    expect(isAvatarKeyFor('user_1', `avatars/user_1/${uuid}.html`)).toBe(false);
  });

  /**
   * The owner segment is compared as a string, never interpolated into the
   * pattern — so a user id full of regex metacharacters matches itself and
   * nothing else.
   */
  it('does not let a user id widen the pattern', () => {
    expect(isAvatarKeyFor('.*', `avatars/user_1/${uuid}.jpg`)).toBe(false);
    expect(isAvatarKeyFor('.*', `avatars/.*/${uuid}.jpg`)).toBe(true);
  });
});
