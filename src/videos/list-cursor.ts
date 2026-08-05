import type { VideoSort } from './dto/list-videos.dto';
import type { VideoRow } from './video.response';

/**
 * Keyset pagination, one encoder per sort (§13.2).
 *
 * A cursor is the *position* of the last row in the active ordering, not a
 * count of rows already seen. Which value that is depends on the sort — a date
 * for `newest`, an integer for `most-viewed` — so this file is the one place
 * that knows the mapping, and both halves of it (what goes into the cursor, and
 * what predicate reads it back) live next to each other where they cannot
 * disagree.
 *
 * **The id is always the second key.** Sorting by `view_count` alone leaves
 * every video with the same count in an undefined order, and an undefined order
 * is one Postgres may return differently on the next request — so page 2 can
 * repeat a row from page 1 and drop another entirely. Pairing the sort column
 * with the primary key makes the ordering total, which is what makes "everything
 * strictly after this row" a well-defined set at all.
 */

export interface DecodedCursor {
  /** The sort column's value: an ISO timestamp, or a number as a string. */
  value: string;
  id: string;
}

interface SortSpec {
  /** The `videos` column this sort keys on. */
  column: 'created_at' | 'view_count' | 'duration_ms';
  direction: 'asc' | 'desc';
  read: (row: VideoRow) => string;
}

export const SORT_SPECS: Record<VideoSort, SortSpec> = {
  newest: {
    column: 'created_at',
    direction: 'desc',
    read: (row) => row.createdAt.toISOString(),
  },
  oldest: {
    column: 'created_at',
    direction: 'asc',
    read: (row) => row.createdAt.toISOString(),
  },
  'most-viewed': {
    column: 'view_count',
    direction: 'desc',
    read: (row) => String(row.viewCount),
  },
  longest: {
    column: 'duration_ms',
    direction: 'desc',
    read: (row) => String(row.durationMs),
  },
};

/**
 * `base64url` rather than the raw `value|id` pair, for one reason: it makes the
 * string obviously opaque. A cursor that looks like a date invites a client to
 * construct one, and the day the sort changes shape that client breaks in a way
 * nobody can attribute to a release here.
 */
export function encodeCursor(sort: VideoSort, row: VideoRow): string {
  return Buffer.from(`${SORT_SPECS[sort].read(row)}|${row.id}`, 'utf8').toString('base64url');
}

/**
 * Returns `null` for anything that is not a cursor this file wrote.
 *
 * Null rather than a 400, deliberately: a stale cursor — from a bookmarked URL,
 * or from a sort the user has since changed — is a request for the *first* page
 * of what they are looking at now, and answering it with an error would turn a
 * back button into a dead end. The worst outcome is a page the user has already
 * seen; the alternative is a screen that will not load.
 */
export function decodeCursor(cursor: string): DecodedCursor | null {
  let decoded: string;
  try {
    decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  } catch {
    return null;
  }

  const separator = decoded.lastIndexOf('|');
  if (separator <= 0) return null;

  const value = decoded.slice(0, separator);
  const id = decoded.slice(separator + 1);
  if (!value || !UUID.test(id)) return null;

  return { value, id };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
