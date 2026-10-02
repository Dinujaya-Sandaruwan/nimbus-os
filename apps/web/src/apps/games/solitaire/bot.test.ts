import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { SolitaireGame } from './model';
import type { DrawMode } from './rules';

/** Plays one deal headless, at most `limit` seconds of it. */
function play(draw: DrawMode, limit: number) {
  const game = new SolitaireGame(draw, gameSound('solitaire'));
  const said: string[] = [];
  const gaveUp = { resigned: false };
  const context: BotContext = {
    say: (event) => said.push(event),
    resign: () => {
      gaveUp.resigned = true;
    },
  };
  const input = game.input;
  const player = bot(game, input, context);
  const dt = game.step;
  let steps = 0;
  while (game.status.value !== 'won' && !gaveUp.resigned && steps * dt < limit) {
    player.step?.(dt);
    game.update(dt);
    input.endStep();
    steps++;
    // Ticks every 50 ms, and the table's clock every second, as the app runs them.
    if (steps % 6 === 0) player.tick?.(0.05);
    if (steps % 120 === 0) game.tick();
  }
  player.dispose?.();
  return { game, resigned: gaveUp.resigned, time: steps * dt, said };
}

describe('Solitaire bot', () => {
  beforeEach(() => {
    // A small LCG, so each run deals and plays the same games.
    let seed = 11;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wins some deals and gives up the rest, each in a few minutes', () => {
    const games = Array.from({ length: 10 }, (_, i) => play(i % 3 === 2 ? 3 : 1, 15 * 60));
    for (const { game, resigned, time } of games) {
      expect(game.status.value === 'won' || resigned).toBe(true);
      expect(time).toBeLessThan(10 * 60);
    }
    const won = games.filter(({ game }) => game.status.value === 'won');
    expect(won.length).toBeGreaterThanOrEqual(2);
    for (const { game } of won) expect(game.score.value).toBeGreaterThan(500);
    expect(won.every(({ said }) => said.includes('big-play'))).toBe(true);
  });
});
