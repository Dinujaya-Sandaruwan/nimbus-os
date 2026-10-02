/** Premiere's audio crossfades, as the gains they give each side. */
import type { TransitionDef } from './types';

/** -60 dB at silence rising evenly in decibels to full volume, then cut to nothing. */
function exponential(x: number): number {
  return x <= 0 ? 0 : Math.pow(10, 3 * (Math.min(1, x) - 1));
}

export const AUDIO_TRANSITIONS: readonly TransitionDef[] = [
  {
    type: 'constant-gain',
    name: 'Constant Gain',
    category: 'audio',
    group: 'Crossfade',
    params: [],
    gains: (p) => [1 - p, p],
  },
  {
    type: 'constant-power',
    name: 'Constant Power',
    category: 'audio',
    group: 'Crossfade',
    params: [],
    // Equal power keeps the loudness steady through the middle of the fade.
    gains: (p) => [Math.cos((p * Math.PI) / 2), Math.sin((p * Math.PI) / 2)],
  },
  {
    type: 'exponential-fade',
    name: 'Exponential Fade',
    category: 'audio',
    group: 'Crossfade',
    params: [],
    gains: (p) => [exponential(1 - p), exponential(p)],
  },
];
