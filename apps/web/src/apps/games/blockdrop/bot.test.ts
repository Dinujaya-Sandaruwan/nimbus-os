import { afterEach, describe, expect, it, vi } from 'vitest';

import { Input, gameSound, type BotContext } from '../engine';
import { bot } from './bot';
import { BlockDropGame } from './model';

/** A small seeded generator in place of Math.random, so a run repeats. */
function seed(value: number): void {
  let state = value;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  });
}

const STEP = 1 / 60;
/** Ten minutes of play at most. */
const LIMIT = 10 * 60 * 60;

/** Lets the bot play one game as the window would run it; returns how it went. */
function play() {
  const game = new BlockDropGame(gameSound('blockdrop'));
  const input = new Input();
  const said: string[] = [];
  const context: BotContext = { say: (event) => said.push(event), resign: () => undefined };
  const player = bot(game, input, context);
  let quads = 0;
  let lines = 0;
  game.lines.subscribe(() => {
    if (game.lines.value - lines >= 4) quads++;
    lines = game.lines.value;
  });
  let steps = 0;
  for (let i = 0; i < LIMIT && game.status.value !== 'over'; i++) {
    if (i % 3 === 0) player.tick?.(0.05);
    if (game.status.value !== 'playing') continue;
    player.step?.(STEP);
    game.update(STEP, input);
    input.endStep();
    steps++;
  }
  player.dispose?.();
  return {
    over: game.status.value === 'over',
    seconds: steps * STEP,
    lines: game.lines.value,
    score: game.score.value,
    quads,
    said,
  };
}

describe('Block Drop bot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts a game after a moment, like a person pressing Play', () => {
    seed(7);
    const game = new BlockDropGame(gameSound('blockdrop'));
    const player = bot(game, new Input(), { say: () => undefined, resign: () => undefined });
    for (let i = 0; i < 10; i++) player.tick?.(0.05);
    expect(game.status.value).toBe('ready');
    for (let i = 0; i < 20; i++) player.tick?.(0.05);
    expect(game.status.value).toBe('playing');
    game.pause();
    player.tick?.(1);
    expect(game.status.value).toBe('paused');
    player.tick?.(0.6);
    expect(game.status.value).toBe('playing');
    player.dispose?.();
  });

  it.each([1, 2])('clears plenty of lines, then tops out as it speeds up (seed %i)', (value) => {
    seed(value);
    const result = play();
    expect(result.over).toBe(true);
    expect(result.lines).toBeGreaterThanOrEqual(60);
    expect(result.score).toBeGreaterThan(40_000);
    expect(result.quads).toBeGreaterThan(0);
    // A game lasts a few minutes, and the bot only remarks now and then.
    expect(result.seconds).toBeGreaterThan(120);
    expect(result.seconds).toBeLessThan(420);
    expect(result.said.length).toBeLessThan(result.seconds / 10);
    expect(result.said).toContain('big-play');
  });
});
