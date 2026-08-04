import { describe, expect, it } from 'vitest';
import { videoRow } from '../../test/fixtures';
import { decodeCursor, encodeCursor } from './list-cursor';

const ID = '7a3f2c8e-0000-4000-8000-000000000001';

describe('encodeCursor', () => {
  it('keys on the column the sort orders by', () => {
    const row = videoRow({
      id: ID,
      createdAt: new Date('2026-08-03T00:00:00Z'),
      viewCount: 42,
      durationMs: 90_000,
    });

    expect(decodeCursor(encodeCursor('newest', row))?.value).toBe('2026-08-03T00:00:00.000Z');
    expect(decodeCursor(encodeCursor('oldest', row))?.value).toBe('2026-08-03T00:00:00.000Z');
    expect(decodeCursor(encodeCursor('most-viewed', row))?.value).toBe('42');
    expect(decodeCursor(encodeCursor('longest', row))?.value).toBe('90000');
  });

  it('always carries the row id, so the ordering is total', () => {
    expect(decodeCursor(encodeCursor('most-viewed', videoRow({ id: ID })))?.id).toBe(ID);
  });

  it('round-trips', () => {
    const row = videoRow({ id: ID, viewCount: 7 });

    expect(decodeCursor(encodeCursor('most-viewed', row))).toEqual({ value: '7', id: ID });
  });
});

describe('decodeCursor', () => {
  /**
   * A stale cursor — a bookmarked URL, or a sort the user has since changed —
   * is a request for the first page of what they are looking at *now*. A 400
   * there turns a back button into a dead end; the worst case for null is a
   * page they have already seen.
   */
  it.each([
    ['not base64 at all', '!!!!'],
    ['no separator', Buffer.from('nothing-here').toString('base64url')],
    ['an empty value', Buffer.from(`|${ID}`).toString('base64url')],
    ['an id that is not a uuid', Buffer.from('42|not-a-uuid').toString('base64url')],
    ['an empty string', ''],
  ])('answers null for %s', (_label, cursor) => {
    expect(decodeCursor(cursor)).toBeNull();
  });

  /** The id is split off the *last* separator, so a value containing one survives. */
  it('keeps a value that contains the separator', () => {
    const cursor = Buffer.from(`a|b|${ID}`).toString('base64url');

    expect(decodeCursor(cursor)).toEqual({ value: 'a|b', id: ID });
  });
});
