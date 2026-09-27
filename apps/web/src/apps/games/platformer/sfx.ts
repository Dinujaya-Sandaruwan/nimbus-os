/** Cloud Hopper's sounds, all synthesised, built once. */
import { note, type Tone } from '../engine';

function melody(notes: [string, number][], wave: Tone['wave'] = 'square', gain = 0.16): Tone[] {
  let at = 0;
  return notes.map(([name, dur]) => {
    const tone: Tone = { wave, freq: note(name), at, dur: dur * 1.1, gain };
    at += dur;
    return tone;
  });
}

export const SFX = {
  jump: [{ wave: 'square', freq: 300, to: 620, dur: 0.13, gain: 0.12 }],
  coin: [
    { wave: 'square', freq: note('B5'), dur: 0.07, gain: 0.12 },
    { wave: 'square', freq: note('E6'), at: 0.06, dur: 0.22, gain: 0.12 },
  ],
  stomp: [
    { wave: 'square', freq: 220, to: 70, dur: 0.14, gain: 0.2 },
    { wave: 'noise', freq: 1400, dur: 0.08, gain: 0.12 },
  ],
  kick: [
    { wave: 'square', freq: 520, to: 120, dur: 0.18, gain: 0.16 },
    { wave: 'noise', freq: 2400, dur: 0.1, gain: 0.1 },
  ],
  bump: [{ wave: 'triangle', freq: 130, to: 70, dur: 0.1, gain: 0.3 }],
  brick: [
    { wave: 'noise', freq: 3000, to: 300, dur: 0.25, gain: 0.3 },
    { wave: 'triangle', freq: 160, to: 60, dur: 0.12, gain: 0.3 },
  ],
  sprout: melody(
    [
      ['C5', 0.04],
      ['G5', 0.04],
      ['C6', 0.04],
      ['D5', 0.04],
      ['A5', 0.04],
      ['D6', 0.04],
    ],
    'triangle',
    0.18,
  ),
  heart: melody(
    [
      ['C5', 0.06],
      ['E5', 0.06],
      ['G5', 0.06],
      ['C6', 0.06],
      ['E6', 0.06],
      ['G6', 0.12],
    ],
    'square',
    0.12,
  ),
  oneUp: melody(
    [
      ['E6', 0.08],
      ['G6', 0.08],
      ['E7', 0.08],
      ['C7', 0.08],
      ['D7', 0.08],
      ['G7', 0.14],
    ],
    'square',
    0.1,
  ),
  gem: melody(
    [
      ['E6', 0.05],
      ['B6', 0.05],
      ['E7', 0.05],
      ['G#7', 0.18],
    ],
    'sine',
    0.2,
  ),
  hurt: [{ wave: 'sawtooth', freq: 440, to: 110, dur: 0.3, gain: 0.14 }],
  spring: [{ wave: 'triangle', freq: 200, to: 900, dur: 0.25, gain: 0.25 }],
  checkpoint: melody(
    [
      ['G5', 0.08],
      ['C6', 0.08],
      ['E6', 0.08],
      ['G6', 0.25],
    ],
    'triangle',
    0.25,
  ),
  hurry: melody(
    Array.from({ length: 8 }, (_, i): [string, number] => [i % 2 ? 'E6' : 'A5', 0.08]),
    'square',
    0.1,
  ),
  die: [
    ...melody(
      [
        ['B4', 0.1],
        ['F5', 0.2],
        ['F5', 0.1],
        ['F5', 0.13],
        ['E5', 0.13],
        ['D5', 0.13],
        ['C5', 0.35],
      ],
      'square',
      0.13,
    ),
    { wave: 'triangle', freq: 330, to: 60, dur: 0.5, gain: 0.2 },
  ],
  pole: [{ wave: 'square', freq: 1400, to: 200, dur: 0.6, gain: 0.08 }],
  firework: [
    { wave: 'noise', freq: 900, to: 200, dur: 0.35, gain: 0.3 },
    { wave: 'triangle', freq: 90, to: 40, dur: 0.2, gain: 0.3 },
  ],
  clear: [
    ...melody([
      ['G4', 0.1],
      ['C5', 0.1],
      ['E5', 0.1],
      ['G5', 0.1],
      ['C6', 0.1],
      ['E6', 0.1],
      ['G6', 0.3],
      ['E6', 0.3],
      ['G#4', 0.1],
      ['C5', 0.1],
      ['D#5', 0.1],
      ['G#5', 0.1],
      ['C6', 0.1],
      ['D#6', 0.1],
      ['G#6', 0.3],
      ['D#6', 0.3],
      ['A#4', 0.1],
      ['D5', 0.1],
      ['F5', 0.1],
      ['A#5', 0.1],
      ['D6', 0.1],
      ['F6', 0.1],
      ['A#6', 0.3],
      ['C7', 0.6],
    ]),
    ...melody(
      [
        ['C3', 0.4],
        ['G3', 0.4],
        ['G#2', 0.4],
        ['D#3', 0.4],
        ['A#2', 0.4],
        ['F3', 0.4],
        ['C3', 0.6],
      ],
      'triangle',
      0.22,
    ),
  ],
  gameOver: melody(
    [
      ['C5', 0.2],
      ['G4', 0.2],
      ['E4', 0.3],
      ['A4', 0.15],
      ['B4', 0.15],
      ['A4', 0.15],
      ['G#4', 0.2],
      ['A#4', 0.2],
      ['G#4', 0.2],
      ['G4', 0.15],
      ['F4', 0.15],
      ['G4', 0.6],
    ],
    'triangle',
    0.25,
  ),
  tick: [{ wave: 'square', freq: 1800, dur: 0.025, gain: 0.05 }],
} satisfies Record<string, Tone[]>;
