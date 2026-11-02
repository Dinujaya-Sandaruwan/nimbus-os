/**
 * Saano's state, shared by the stage he stands on, the game picker and the
 * director that runs his visits: where he is in a visit, what he is
 * playing, what he is saying and how he is standing.
 */
import { create } from 'zustand';

import type { Pose } from './poses';

/**
 * Where Saano is in a visit: away, arriving, waiting for a game to be
 * picked, opening it, playing, reacting to the end of a game, or leaving.
 */
export type Phase = 'away' | 'hello' | 'picking' | 'loading' | 'playing' | 'over' | 'leaving';

export interface Speech {
  /** Changes with every line, so saying the same words again restarts the bubble. */
  id: number;
  text: string;
}

export interface SaanoState {
  phase: Phase;
  /** The game he is playing or last played. */
  gameId: string | null;
  /** That game's window. */
  windowId: string | null;
  speech: Speech | null;
  pose: Pose;
}

export const useSaano = create<SaanoState>()(() => ({
  phase: 'away',
  gameId: null,
  windowId: null,
  speech: null,
  pose: 'base',
}));
