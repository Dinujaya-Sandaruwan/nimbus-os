import { describe, expect, it } from 'vitest';

import { Board, FLAG, HIDDEN, LEVELS, QUESTION } from './board';

describe('Board', () => {
  it('keeps the first click and its neighbours clear of mines', () => {
    for (let run = 0; run < 50; run++) {
      const board = new Board(LEVELS.expert);
      const first = 5 * board.cols + 10;
      board.open(first);
      expect(board.mine.reduce((sum, m) => sum + m, 0)).toBe(99);
      for (const cell of [first, ...board.neighbours(first)])
        expect(board.isMine(cell)).toBe(false);
      expect(board.count[first]).toBe(0);
    }
  });

  it('opens a whole empty area at once, nearest cells first', () => {
    const board = new Board({ name: 'Test', cols: 5, rows: 1, mines: 1 });
    // The last pick of the shuffle puts the one mine at the far end.
    board.plant(0, () => 0.999);
    expect(board.isMine(4)).toBe(true);
    const { opened, hit } = board.open(0);
    expect(hit).toBeNull();
    expect(opened).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    expect(board.cleared).toBe(true);
  });

  it('cycles marks and keeps count of the flags', () => {
    const board = new Board(LEVELS.beginner);
    expect(board.mark(0, true)).toBe(FLAG);
    expect(board.flags).toBe(1);
    expect(board.mark(0, true)).toBe(QUESTION);
    expect(board.flags).toBe(0);
    expect(board.mark(0, true)).toBe(HIDDEN);
    expect(board.mark(0, false)).toBe(FLAG);
    expect(board.mark(0, false)).toBe(HIDDEN);
  });

  it('chords only when the flags around a number match it', () => {
    const board = new Board({ name: 'Test', cols: 3, rows: 3, mines: 1 });
    board.plant(8, () => 0);
    const mine = board.mine.indexOf(1);
    const number = board.neighbours(mine).find((n) => !board.isMine(n)) ?? 0;
    board.open(number);
    expect(board.canChord(number)).toBe(false);
    board.mark(mine, false);
    expect(board.canChord(number)).toBe(board.chordTargets(number).covered.length > 0);
  });

  it('flags every mine when the board is cleared', () => {
    const board = new Board(LEVELS.beginner);
    board.open(40);
    const flagged = board.flagAllMines();
    expect(flagged.length).toBe(10);
    expect(board.flags).toBe(10);
  });
});
