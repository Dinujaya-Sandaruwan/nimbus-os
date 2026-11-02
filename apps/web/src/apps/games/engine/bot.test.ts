import { afterEach, describe, expect, it, vi } from 'vitest';

import { Keys, Stamina, botPilot, defineBot, type Bot, type BotContext } from './bot';
import type { CanvasGame } from './GameCanvas';
import { Input } from './input';
import { pilotWindow } from './pilot';

class Toy implements CanvasGame {
  readonly width = 10;
  readonly height = 10;
  update(): void {
    // A game that does nothing.
  }
  render(): void {
    // Nor draws anything.
  }
}

const context: BotContext = { say: () => undefined, resign: () => undefined };

describe('Keys', () => {
  it('taps a key for exactly one update', () => {
    const input = new Input();
    const keys = new Keys(input);
    keys.tap('Space');
    expect(input.pressed('Space')).toBe(true);
    input.endStep();
    keys.step();
    expect(input.held('Space')).toBe(false);
  });

  it('taps a held key as a fresh press and keeps holding it', () => {
    const input = new Input();
    const keys = new Keys(input);
    keys.hold('ArrowLeft');
    input.endStep();
    keys.tap('ArrowLeft');
    expect(input.pressed('ArrowLeft')).toBe(true);
    input.endStep();
    keys.step();
    expect(input.held('ArrowLeft')).toBe(true);
  });

  it('lets go of everything', () => {
    const input = new Input();
    const keys = new Keys(input);
    keys.hold('KeyA');
    keys.tap('KeyB');
    keys.releaseAll();
    expect(input.held('KeyA', 'KeyB')).toBe(false);
  });
});

describe('Stamina', () => {
  it('slips more the longer it plays', () => {
    const stamina = new Stamina(60, () => 0.15);
    expect(stamina.slip(0.1)).toBe(false);
    stamina.update(60);
    expect(stamina.tiredness).toBeCloseTo(2);
    expect(stamina.slip(0.1)).toBe(true);
  });
});

describe('botPilot', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('makes a bot for each game and runs its steps and ticks', () => {
    vi.useFakeTimers();
    const step = vi.fn();
    const tick = vi.fn();
    const dispose = vi.fn();
    const made: CanvasGame[] = [];
    const pilot = botPilot((game): Bot => {
      made.push(game);
      return { step, tick, dispose };
    }, context);
    const game = new Toy();
    pilot.attach(game, new Input());
    pilot.step(1 / 60);
    vi.advanceTimersByTime(120);
    expect(made).toEqual([game]);
    expect(step).toHaveBeenCalledWith(1 / 60);
    expect(tick).toHaveBeenCalledTimes(2);

    pilot.attach(new Toy(), new Input());
    expect(dispose).toHaveBeenCalledTimes(1);
    pilot.detach?.();
    vi.advanceTimersByTime(200);
    expect(dispose).toHaveBeenCalledTimes(2);
    expect(tick).toHaveBeenCalledTimes(2);
  });
});

describe('defineBot', () => {
  it('only plays its own game', () => {
    class Other extends Toy {}
    const factory = defineBot(Other, () => ({}));
    expect(() => factory(new Toy(), new Input(), context)).toThrow();
    expect(factory(new Other(), new Input(), context)).toEqual({});
  });
});

describe('pilotWindow', () => {
  it('detaches the pilot it hands the window to, once', () => {
    const detach = vi.fn();
    const release = pilotWindow('w1', { attach: () => undefined, step: () => undefined, detach });
    release();
    release();
    expect(detach).toHaveBeenCalledTimes(1);
  });

  it('replaces the pilot of a window', () => {
    const first = vi.fn();
    const second = vi.fn();
    const releaseFirst = pilotWindow('w2', { attach: vi.fn(), step: vi.fn(), detach: first });
    const releaseSecond = pilotWindow('w2', { attach: vi.fn(), step: vi.fn(), detach: second });
    expect(first).toHaveBeenCalledTimes(1);
    releaseFirst();
    expect(second).not.toHaveBeenCalled();
    releaseSecond();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
