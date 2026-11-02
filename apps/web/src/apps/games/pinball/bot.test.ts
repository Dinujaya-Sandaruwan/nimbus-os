import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { PinballGame } from './model';

/** Plays one game headless, at most `limit` seconds of it. */
function play(limit: number) {
  const game = new PinballGame({ sound: gameSound('pinball') });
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

describe('Pinball bot', () => {
  beforeEach(() => {
    // A small LCG, so each run plays the same game.
    let seed = 11;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps balls in play and scores, then drains its last ball', () => {
    const { game, time, said } = play(12 * 60);
    expect(game.status.value).toBe('over');
    expect(game.score.value).toBeGreaterThan(50_000);
    expect(time).toBeGreaterThan(60);
    expect(time).toBeLessThan(6 * 60);
    // It only remarks on its own slips, saves and big plays.
    expect(said.every((event) => ['slip', 'close-call', 'big-play'].includes(event))).toBe(true);
  });
});
