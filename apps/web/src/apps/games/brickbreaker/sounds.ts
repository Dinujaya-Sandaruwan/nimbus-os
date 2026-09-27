/** Brick Breaker's sound effects, as tones for the game's synthesiser. */
import type { Tone } from '../engine';

import { WIDTH } from './levels';

/** Stereo position for something at `x`. */
const pan = (x: number) => (x / WIDTH) * 1.2 - 0.6;

/** Notes played one after another, `gap` seconds apart. */
const run = (freqs: number[], gap: number, tone: Omit<Tone, 'freq' | 'at'>): Tone[] =>
  freqs.map((freq, i) => ({ ...tone, freq, at: i * gap }));

export const SOUNDS = {
  launch: (): Tone[] => [{ wave: 'triangle', freq: 440, to: 880, dur: 0.09, gain: 0.16 }],
  expire: (): Tone[] => [{ wave: 'triangle', freq: 660, to: 330, dur: 0.15, gain: 0.1 }],
  wall: (x: number): Tone[] => [
    { wave: 'triangle', freq: 190, dur: 0.05, gain: 0.12, pan: pan(x) },
  ],
  paddle: (x: number): Tone[] => [
    { wave: 'square', freq: 392, to: 523, dur: 0.06, gain: 0.13, pan: pan(x) },
    { wave: 'triangle', freq: 784, dur: 0.05, gain: 0.08, at: 0.01, pan: pan(x) },
  ],
  metal: (x: number): Tone[] => [
    { wave: 'triangle', freq: 1760, dur: 0.14, gain: 0.1, pan: pan(x) },
    { wave: 'sine', freq: 2637, dur: 0.2, gain: 0.07, pan: pan(x) },
    { wave: 'sine', freq: 3951, dur: 0.09, gain: 0.04, pan: pan(x) },
  ],
  crack: (x: number): Tone[] => [
    { wave: 'noise', freq: 4000, dur: 0.06, gain: 0.22, pan: pan(x) },
    { wave: 'square', freq: 220, to: 160, dur: 0.07, gain: 0.1, pan: pan(x) },
  ],
  /** Higher rows ring higher. */
  brick: (row: number, x: number): Tone[] => {
    const freq = 1175 - row * 70;
    return [
      { wave: 'square', freq, dur: 0.05, gain: 0.12, pan: pan(x) },
      { wave: 'triangle', freq: freq * 1.5, at: 0.03, dur: 0.08, gain: 0.08, pan: pan(x) },
    ];
  },
  boom: (x: number): Tone[] => [
    { wave: 'noise', freq: 1600, to: 120, dur: 0.55, gain: 0.45, pan: pan(x) },
    { wave: 'sawtooth', freq: 120, to: 35, dur: 0.45, gain: 0.2 },
  ],
  laser: (): Tone[] => [
    { wave: 'sawtooth', freq: 1500, to: 300, dur: 0.1, gain: 0.08 },
    { wave: 'square', freq: 900, to: 200, dur: 0.08, gain: 0.05 },
  ],
  power: (): Tone[] => run([523, 659, 784, 1047], 0.05, { wave: 'triangle', dur: 0.1, gain: 0.14 }),
  oneUp: (): Tone[] => run([784, 988, 1175, 1568], 0.07, { wave: 'square', dur: 0.08, gain: 0.1 }),
  lose: (): Tone[] => [
    ...[494, 440, 392, 330].map((freq, i) => ({
      wave: 'square' as const,
      freq,
      to: freq * 0.94,
      at: i * 0.13,
      dur: 0.14,
      gain: 0.13,
    })),
    { wave: 'sawtooth', freq: 220, to: 55, at: 0.52, dur: 0.5, gain: 0.14 },
  ],
  clear: (): Tone[] => [
    ...run([523, 659, 784, 1047, 784, 1047], 0.1, { wave: 'square', dur: 0.11, gain: 0.11 }),
    { wave: 'triangle', freq: 1047, at: 0.62, dur: 0.6, gain: 0.14 },
    { wave: 'triangle', freq: 1319, at: 0.62, dur: 0.6, gain: 0.1 },
    { wave: 'triangle', freq: 1568, at: 0.62, dur: 0.6, gain: 0.1 },
  ],
  firework: (): Tone[] => [{ wave: 'noise', freq: 2500, to: 300, dur: 0.25, gain: 0.12 }],
};

export type SoundName = keyof typeof SOUNDS;
