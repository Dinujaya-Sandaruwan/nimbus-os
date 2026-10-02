import { afterEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { MazeChaseGame } from './model';

/** Plays one game headless, at most `limit` seconds of it. */
function play(limit: number) {
  const game = new MazeChaseGame({ sound: gameSound('mazechase') });
  const input = new Input();
  const context: BotContext = { say: () => undefined, resign: () => undefined };
  const player = bot(game, input, context);
  const dt = game.step;
  let time = 0;
  let steps = 0;
  while (game.status.value !== 'over' && time < limit) {
    if (game.status.value === 'playing') {
      player.step?.(dt);
      game.update(dt, input);
      input.endStep();
      time += dt;
    }
    if (++steps % 3 === 0) player.tick?.(0.05);
  }
  player.dispose?.();
  return { game, time };
}

function seed(start: number) {
  // A small LCG, so each run plays the same game.
  let state = start;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  });
}

describe('Maze Muncher bot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // A whole game is minutes of play, so give it longer than a unit test.
  it('clears mazes, then tires and is caught', { timeout: 30_000 }, () => {
    seed(7);
    const { game, time } = play(10 * 60);
    expect(game.status.value).toBe('over');
    expect(game.level.value).toBeGreaterThanOrEqual(2);
    expect(game.score.value).toBeGreaterThan(8000);
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(7 * 60);
  });
});
