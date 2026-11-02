import { rangeContains, type RangeRef } from './address';

/** One post in a comment thread: the comment that starts it, or a reply. */
export interface CommentPost {
  /** Unique in the workbook; the first post's id is the thread's. */
  id: string;
  author: string;
  text: string;
  /** When it was posted, as an ISO date and time. */
  date: string;
}

/**
 * Review > Comments: a conversation on a cell, marked by a purple corner
 * and shown on hovering it. A cell has a thread or a note, not both.
 */
export interface CommentThread {
  row: number;
  col: number;
  /** The comment that starts it, then the replies, oldest first. */
  posts: CommentPost[];
  /** Resolved threads stay, greyed, until reopened or deleted. */
  resolved?: boolean;
}

/** The thread on a cell. */
export function commentAt(
  threads: readonly CommentThread[] | undefined,
  row: number,
  col: number,
): CommentThread | undefined {
  return threads?.find((thread) => thread.row === row && thread.col === col);
}

/** `threads` less those on the cells of `ranges`; the same list when none is. */
export function withoutComments(
  threads: CommentThread[],
  ranges: readonly RangeRef[],
): CommentThread[] {
  const on = (thread: CommentThread) =>
    ranges.some((range) => rangeContains(range, thread.row, thread.col));
  return threads.some(on) ? threads.filter((thread) => !on(thread)) : threads;
}

/** Threads in reading order, across each row and then down. */
export function commentsInOrder(threads: readonly CommentThread[]): CommentThread[] {
  return [...threads].sort((a, b) => a.row - b.row || a.col - b.col);
}

/** A new post's id, in the braced GUID form Excel gives its comments. */
export function newPostId(): string {
  return `{${crypto.randomUUID().toUpperCase()}}`;
}
