import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { BrickBreakerGame } from './model';

/** Plays one game headless, at most `limit` seconds of it. */
function play(limit: number) {
  const game = new BrickBreakerGame({ sound: gameSound('brickbreaker') });
  const input = new Input();
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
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
  return { game, time, said };
}

describe('Brick Breaker bot', () => {
  beforeEach(() => {
    // A small LCG, so each run plays the same game.
    let seed = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears levels, then tires and loses its last ball', () => {
    const { game, time, said } = play(12 * 60);
    expect(game.status.value).toBe('over');
    expect(game.level.value).toBeGreaterThanOrEqual(2);
    expect(game.score.value).toBeGreaterThan(5000);
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(8 * 60);
    // It only remarks on its own slips, saves and big plays.
    expect(said.every((event) => ['slip', 'close-call', 'big-play'].includes(event))).toBe(true);
  });
});
