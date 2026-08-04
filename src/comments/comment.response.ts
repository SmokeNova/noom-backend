import { initialsOf } from '../sharing/watch.response';

/**
 * A comment as the web app renders it.
 *
 * `body` is plain text and leaves this process as plain text. Nothing here is
 * markup, nothing is sanitized on the way out, and the web app must never put it
 * through `dangerouslySetInnerHTML` (§10.2) — the safe rendering is React's
 * default, and the only enrichment allowed is linkifying URLs client-side.
 */
export interface CommentAuthor {
  id: string;
  name: string;
  initials: string;
}

export interface CommentReactionSummary {
  emoji: string;
  count: number;
  /** Whether the caller is one of the `count`. Drives the pressed state. */
  mine: boolean;
}

export interface CommentResponse {
  id: string;
  parentId: string | null;
  body: string;
  /** Null for a general comment; a position on the scrubber otherwise (§10.1). */
  timestampMs: number | null;
  author: CommentAuthor;
  createdAt: string;
  editedAt: string | null;
  reactions: CommentReactionSummary[];
  /**
   * Permissions computed here rather than re-derived in the browser. The server
   * enforces both regardless — these only decide whether a button is drawn, and
   * a button drawn for an action that will be refused is a worse lie than one
   * that is missing.
   */
  canEdit: boolean;
  canDelete: boolean;
  /** One level only (§10.1). Always empty on a reply. */
  replies: CommentResponse[];
}

/** §10.2: the author may edit for fifteen minutes, and then it is a record. */
export const COMMENT_EDIT_WINDOW_MS = 15 * 60 * 1000;

export function withinEditWindow(createdAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - createdAt.getTime() <= COMMENT_EDIT_WINDOW_MS;
}

export function toAuthor(id: string, name: string | null, fallbackName: string): CommentAuthor {
  const resolved = name ?? fallbackName;
  return { id, name: resolved, initials: initialsOf(resolved) };
}
