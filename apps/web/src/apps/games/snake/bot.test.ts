import { afterEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { SnakeGame } from './model';

const DT = 1 / 60;
/** Simulated seconds a game may take before the test gives up on it. */
const LIMIT = 10 * 60;
/** Milliseconds a test may run: minutes of play take a moment to simulate. */
const SLOW = 20_000;

/** A small seeded generator in place of Math.random. */
function seed(value: number) {
  let state = value;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  });
}

/** Plays one game with the bot; returns its score, length and seconds played. */
function play(wrap: boolean) {
  const game = new SnakeGame({ wrap, sound: gameSound('snake') });
  const input = new Input();
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
  const player = bot(game, input, context);
  let seconds = 0;
  for (let i = 0; seconds < LIMIT && game.status.value !== 'over'; i++) {
    if (i % 3 === 0) player.tick?.(0.05);
    if (game.status.value !== 'playing') continue;
    player.step?.(DT);
    game.update(DT, input);
    input.endStep();
    seconds += DT;
  }
  player.dispose?.();
  return { status: game.status.value, score: game.score.value, seconds, said };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Snake bot', () => {
  it(
    'eats a lot of apples and dies in the end',
    () => {
      const games = [1, 2, 3].map((value) => {
        seed(value);
        return play(false);
      });
      for (const result of games) {
        expect(result.status).toBe('over');
        expect(result.score).toBeGreaterThan(1000);
      }
      const average = games.reduce((sum, g) => sum + g.seconds, 0) / games.length;
      expect(average).toBeGreaterThan(90);
      expect(average).toBeLessThan(420);
    },
    SLOW,
  );

  it(
    'plays with wrapping edges too',
    () => {
      seed(9);
      const result = play(true);
      expect(result.status).toBe('over');
      expect(result.score).toBeGreaterThan(1000);
    },
    SLOW,
  );
});
