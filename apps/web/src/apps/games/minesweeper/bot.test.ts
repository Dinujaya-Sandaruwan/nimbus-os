import { afterEach, describe, expect, it, vi } from 'vitest';

import { gameSound, type BotContext } from '../engine';
import { Board, LEVELS, OPEN, type Difficulty } from './board';
import { bot } from './bot';
import { MinesweeperGame } from './model';
import { deduce, risks } from './solver';

const DT = 1 / 60;
/** Simulated seconds a game may take before the test gives up on it. */
const LIMIT = 15 * 60;

/** A small seeded generator in place of Math.random. */
function seed(value: number) {
  let state = value;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  });
}

/** Plays one game with the bot; returns how it ended and how long it took. */
function play(difficulty: Difficulty) {
  const game = new MinesweeperGame({ difficulty, sound: gameSound('minesweeper') });
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
  const player = bot(game, game.input, context);
  let seconds = 0;
  for (let i = 0; seconds < LIMIT; i++) {
    const status = game.status.value;
    if (status === 'won' || status === 'lost') break;
    if (i % 3 === 0) player.tick?.(0.05);
    player.step?.(DT);
    game.update(DT);
    game.input.endStep();
    seconds += DT;
  }
  player.dispose?.();
  return { status: game.status.value, seconds, said };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Minesweeper solver', () => {
  it('only ever calls a cell safe or mined when it is', () => {
    seed(3);
    for (let run = 0; run < 30; run++) {
      const board = new Board(LEVELS.intermediate);
      board.open(8 * board.cols + 8);
      // Keep opening what it proves safe, checking each step.
      for (let known = deduce(board); known.safe.size > 0; known = deduce(board)) {
        for (const cell of known.safe) expect(board.isMine(cell)).toBe(false);
        for (const cell of known.mines) expect(board.isMine(cell)).toBe(true);
        for (const cell of known.safe) board.open(cell);
      }
      const chances = risks(board, deduce(board));
      for (const [cell, chance] of chances) {
        expect(chance).toBeGreaterThanOrEqual(-1e-9);
        expect(chance).toBeLessThanOrEqual(1 + 1e-9);
        if (chance < 1e-9) expect(board.isMine(cell)).toBe(false);
        if (chance > 1 - 1e-9) expect(board.isMine(cell)).toBe(true);
        expect(board.state[cell]).not.toBe(OPEN);
      }
    }
  });
});

describe('Minesweeper bot', () => {
  it('wins most beginner games and always finishes', () => {
    const games = Array.from({ length: 20 }, (_, i) => {
      seed(i + 1);
      return play('beginner');
    });
    for (const result of games) expect(['won', 'lost']).toContain(result.status);
    const wins = games.filter((g) => g.status === 'won').length;
    expect(wins).toBeGreaterThanOrEqual(14);
    // A person's pace: no instant clears.
    for (const result of games.filter((g) => g.status === 'won')) {
      expect(result.seconds).toBeGreaterThan(4);
    }
  });

  it('finishes intermediate games', () => {
    for (const value of [5, 6]) {
      seed(value);
      const result = play('intermediate');
      expect(['won', 'lost']).toContain(result.status);
    }
  });
});
