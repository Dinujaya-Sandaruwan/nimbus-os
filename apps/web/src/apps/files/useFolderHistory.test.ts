import { describe, expect, it } from 'vitest';

import { historyAt, step, visit } from './useFolderHistory';

describe('folder history', () => {
  it('starts a new folder at the top and remembers how far down the last one was', () => {
    const history = visit(historyAt('/a'), '/b', 240);
    expect(history.index).toBe(1);
    expect(history.stack).toEqual([
      { path: '/a', scrollTop: 240 },
      { path: '/b', scrollTop: 0 },
    ]);
  });

  it('goes back to where a folder was left, and forward again', () => {
    const inB = visit(historyAt('/a'), '/b', 240);
    const back = step(inB, -1, 90);
    expect(back.stack[back.index]).toEqual({ path: '/a', scrollTop: 240 });
    const forward = step(back, 1, 240);
    expect(forward.stack[forward.index]).toEqual({ path: '/b', scrollTop: 90 });
  });

  it('forgets what was ahead when going somewhere new', () => {
    const back = step(visit(historyAt('/a'), '/b', 0), -1, 0);
    expect(visit(back, '/c', 0).stack.map((place) => place.path)).toEqual(['/a', '/c']);
  });

  it('stays put, as the same history, when there is nowhere to go', () => {
    const history = historyAt('/a');
    expect(visit(history, '/a', 50)).toBe(history);
    expect(step(history, -1, 50)).toBe(history);
    expect(step(history, 1, 50)).toBe(history);
  });
});
