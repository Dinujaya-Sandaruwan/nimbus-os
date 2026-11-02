import { afterEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { PlatformerGame } from './model';

/** Plays one game headless, at most `limit` seconds of it. */
function play(limit: number) {
  const game = new PlatformerGame(gameSound('platformer'));
  const input = new Input();
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
  const player = bot(game, input, context);
  const dt = game.step;
  let time = 0;
  let steps = 0;
  let cleared = 0;
  game.status.subscribe(() => {
    if (game.status.value === 'clear' || game.status.value === 'won') cleared++;
  });
  while (game.status.value !== 'over' && game.status.value !== 'won' && time < limit) {
    if (game.status.value === 'playing') {
      player.step?.(dt);
      game.update(dt, input);
      input.endStep();
      time += dt;
    }
    if (++steps % 3 === 0) player.tick?.(0.05);
  }
  player.dispose?.();
  return { game, time, said, cleared };
}

function seed(start: number) {
  // A small LCG, so each run plays the same game.
  let state = start;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  });
}

describe('Cloud Hopper bot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears worlds and finishes a game in a few minutes', () => {
    seed(7);
    const { game, time, said } = play(20 * 60);
    expect(game.status.value).toBe('won');
    expect(game.score.value).toBeGreaterThan(10_000);
    // A real-feeling game: not a speedrun, and over within minutes.
    expect(time).toBeGreaterThan(90);
    expect(time).toBeLessThan(6 * 60);
    const allowed = ['slip', 'close-call', 'big-play', 'thinking', 'guess'];
    for (const event of said) expect(allowed).toContain(event);
  }, 30_000);
});
