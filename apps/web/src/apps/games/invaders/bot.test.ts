import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { InvadersGame } from './model';

/** Plays one game headless, at most `limit` seconds of it. */
function play(limit: number) {
  const game = new InvadersGame(gameSound('invaders'));
  const input = new Input();
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
  const player = bot(game, input, context);
  const dt = 1 / 60;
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

describe('Invaders bot', () => {
  beforeEach(() => {
    // A small LCG, so each run plays the same game.
    let seed = 5;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears waves, then tires and loses its last cannon', () => {
    const games = [play(15 * 60), play(15 * 60), play(15 * 60)];
    for (const { game, time, said } of games) {
      expect(said).toContain('close-call');
      expect(game.status.value).toBe('over');
      expect(game.wave.value).toBeGreaterThanOrEqual(3);
      expect(game.score.value).toBeGreaterThan(2000);
      expect(time).toBeGreaterThan(90);
      expect(time).toBeLessThan(7 * 60);
    }
  });
});
