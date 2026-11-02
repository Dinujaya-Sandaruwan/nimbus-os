/**
 * Letting the computer play: a pilot takes over a game window, pressing
 * keys and clicking on the game's Input in place of the player, who sits
 * back and watches. A piloted game keeps running when its window loses
 * focus, ignores the player's keys and clicks, and its scores don't go
 * into the high score tables.
 */
import { create } from 'zustand';

import { useWindow } from '@/shell/window/WindowContext';

import type { CanvasGame } from './GameCanvas';
import type { Input } from './input';

export interface Pilot {
  /**
   * The window's game and the Input it reads, once its canvas is up, and
   * again whenever the app replaces the game (e.g. a changed option).
   */
  attach(game: CanvasGame, input: Input): void;
  /** Runs before each fixed update while the game is running. */
  step(dt: number): void;
  /** The pilot has let go of the window. */
  detach?(): void;
}

const usePilots = create<{ pilots: Record<string, Pilot> }>()(() => ({ pilots: {} }));

/**
 * Hands the game in a window to `pilot` (in place of any other), before
 * or after the window's game has loaded. Returns a function that gives the
 * controls back.
 */
export function pilotWindow(windowId: string, pilot: Pilot): () => void {
  const previous = usePilots.getState().pilots[windowId];
  usePilots.setState((s) => ({ pilots: { ...s.pilots, [windowId]: pilot } }));
  if (previous !== pilot) previous?.detach?.();
  return () => {
    if (usePilots.getState().pilots[windowId] !== pilot) return;
    usePilots.setState((s) => {
      const { [windowId]: _released, ...pilots } = s.pilots;
      return { pilots };
    });
    pilot.detach?.();
  };
}

/** The pilot playing the game in this window, if any. */
export function usePilot(): Pilot | undefined {
  const { id } = useWindow();
  return usePilots((s) => s.pilots[id]);
}
