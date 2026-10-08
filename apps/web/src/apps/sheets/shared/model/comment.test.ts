import { describe, expect, it } from 'vitest';

import {
  commentAt,
  commentsInOrder,
  newPostId,
  withoutComments,
  type CommentThread,
} from './comment';

const thread = (row: number, col: number): CommentThread => ({ row, col, posts: [] });

describe('comment threads', () => {
  it('finds the thread on a cell', () => {
    const threads = [thread(1, 2), thread(3, 0)];
    expect(commentAt(threads, 3, 0)).toBe(threads[1]);
    expect(commentAt(threads, 2, 1)).toBeUndefined();
    expect(commentAt(undefined, 0, 0)).toBeUndefined();
  });

  it('takes threads off ranges, keeping the same list when none is there', () => {
    const threads = [thread(1, 2), thread(3, 0)];
    expect(withoutComments(threads, [{ top: 0, left: 0, bottom: 2, right: 2 }])).toEqual([
      thread(3, 0),
    ]);
    expect(withoutComments(threads, [{ top: 5, left: 0, bottom: 9, right: 9 }])).toBe(threads);
  });

  it('orders threads across each row, then down, and gives posts GUIDs', () => {
    expect(commentsInOrder([thread(4, 0), thread(1, 5), thread(1, 2)])).toEqual([
      thread(1, 2),
      thread(1, 5),
      thread(4, 0),
    ]);
    expect(newPostId()).toMatch(
      /^\{[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\}$/,
    );
    expect(newPostId()).not.toBe(newPostId());
  });
});
