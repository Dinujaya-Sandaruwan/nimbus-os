import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input, Signal, type CanvasGame, type Pilot } from '@/apps/games/engine';
import type * as Engine from '@/apps/games/engine';
import { STAGE_WIDTH } from '@/apps/saano/shared/layout';
import { useSaano } from '@/apps/saano/shared/store';
import { useWindowsStore } from '@/stores/windows';

import { dismiss, play, poke, summon } from './director';
import { LINES, LineBag, fill } from './lines';
import { gameBounds } from './placement';

/** The pilots Saano hands game windows to, to attach a game as its window would. */
const pilots = vi.hoisted(() => [] as Pilot[]);

vi.mock('@/apps/games/engine', async (importOriginal) => {
  const engine = await importOriginal<typeof Engine>();
  return {
    ...engine,
    pilotWindow: (windowId: string, pilot: Pilot) => {
      pilots.push(pilot);
      return engine.pilotWindow(windowId, pilot);
    },
  };
});

vi.mock('./bots', () => ({ BOTS: { snake: () => Promise.resolve(() => ({})) } }));

/** A game with the signals the director watches. */
class Game implements CanvasGame {
  readonly width = 10;
  readonly height = 10;
  readonly status = new Signal('playing');
  readonly lives = new Signal(3);
  update(): void {
    // Played by hand in these tests.
  }
  render(): void {
    // Nothing to see.
  }
}

/** Starts a game the way its window would, once Saano has opened it. */
function attachGame(): Game {
  const game = new Game();
  pilots.at(-1)?.attach(game, new Input());
  return game;
}

const saanoWindows = () =>
  Object.values(useWindowsStore.getState().windows).filter((w) => w.appId === 'saano');

describe('lines', () => {
  it('fills in the details it has', () => {
    expect(fill('{what}! Level {level}', { what: 'Tetris' })).toBe('Tetris! Level {level}');
  });

  it('says every line of a kind before repeating one, and never twice running', () => {
    const bag = new LineBag();
    const lines = LINES.brag;
    let last = '';
    for (let round = 0; round < 5; round++) {
      const said = lines.map(() => bag.pick('brag', lines));
      expect(new Set(said).size).toBe(lines.length);
      expect(said[0]).not.toBe(last);
      last = said[said.length - 1] ?? '';
    }
  });
});

describe('gameBounds', () => {
  const work = { x: 0, y: 28, width: 1400, height: 800 };

  it('opens a game to the left of Saano, centred top to bottom', () => {
    const bounds = gameBounds(work, { width: 600, height: 500 });
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(work.width - STAGE_WIDTH);
    expect(bounds.y).toBe(28 + 150);
    expect(bounds.width).toBe(600);
  });

  it('shrinks a game that would not fit beside him', () => {
    const bounds = gameBounds({ ...work, width: 700, height: 400 }, { width: 900, height: 700 });
    expect(bounds.x).toBeGreaterThanOrEqual(12);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(700 - STAGE_WIDTH);
    expect(bounds.height).toBeLessThanOrEqual(400 - 24);
  });
});

describe('a visit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    dismiss();
    vi.runAllTimers();
    for (const id of Object.keys(useWindowsStore.getState().windows)) {
      useWindowsStore.getState().close(id);
    }
    vi.useRealTimers();
  });

  it('arrives, asks for a game and plays it beside him', async () => {
    useWindowsStore.getState().open('saano');
    summon();
    expect(useSaano.getState().phase).toBe('hello');
    expect(useSaano.getState().speech).not.toBeNull();
    vi.advanceTimersByTime(3000);
    expect(useSaano.getState().phase).toBe('picking');

    await expect(play('snake')).resolves.toBe(true);
    const { phase, windowId } = useSaano.getState();
    expect(phase).toBe('playing');
    expect(useWindowsStore.getState().windows[windowId ?? '']?.appId).toBe('snake');
    expect(saanoWindows()).toHaveLength(0);
  });

  it('remarks on lives lost, reacts to the end and asks for another game', async () => {
    summon();
    await play('snake');
    const game = attachGame();
    game.lives.set(2);
    expect(LINES.lifeLost).toContain(useSaano.getState().speech?.text);
    game.status.set('over');
    expect(useSaano.getState().phase).toBe('over');
    expect(LINES.lost).toContain(useSaano.getState().speech?.text);
    vi.advanceTimersByTime(6000);
    expect(saanoWindows()).toHaveLength(1);
    summon();
    expect(useSaano.getState().phase).toBe('picking');
  });

  it('goes home when the picker is closed before a game is picked', () => {
    const id = useWindowsStore.getState().open('saano');
    summon();
    useWindowsStore.getState().close(id ?? '');
    expect(useSaano.getState().phase).toBe('leaving');
    vi.advanceTimersByTime(2000);
    expect(useSaano.getState().phase).toBe('away');
  });

  it('complains when the game is closed under him', async () => {
    summon();
    await play('snake');
    useWindowsStore.getState().close(useSaano.getState().windowId ?? '');
    expect(useSaano.getState().phase).toBe('over');
    expect(LINES.closed).toContain(useSaano.getState().speech?.text);
  });

  it('only answers a poke while visiting', () => {
    poke();
    expect(useSaano.getState().speech).toBeNull();
    summon();
    vi.advanceTimersByTime(10_000);
    poke();
    expect(LINES.poke).toContain(useSaano.getState().speech?.text);
  });
});
