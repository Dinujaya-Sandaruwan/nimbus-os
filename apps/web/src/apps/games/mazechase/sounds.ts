/**
 * Maze Muncher's sounds, all synthesised: the chomp, the background hum
 * that changes with the chase, and the short jingles.
 */
import { note, type GameSound, type SustainedSound, type Tone } from '../engine';

/** The start jingle, in sixteenth notes; `null` is a rest. */
const MELODY: (string | null)[] = [
  'C5',
  'G5',
  'E5',
  'G5',
  'C6',
  null,
  'G5',
  null,
  'D5',
  'A5',
  'F5',
  'A5',
  'D6',
  null,
  'A5',
  null,
  'E5',
  'G5',
  'C6',
  'E6',
  'D6',
  'B5',
  'G5',
  'D6',
  'C6',
  null,
  'G5',
  null,
  'C6',
  null,
  null,
  null,
];
const BASS = ['C3', 'G3', 'D3', 'A3', 'E3', 'G3', 'C3', 'C3'];
const SIXTEENTH = 0.085;

/** Seconds the start jingle lasts. */
export const JINGLE_TIME = MELODY.length * SIXTEENTH;

export function playJingle(sound: GameSound): void {
  const tones: Tone[] = [];
  MELODY.forEach((name, i) => {
    if (!name) return;
    tones.push({
      wave: 'square',
      freq: note(name),
      at: i * SIXTEENTH,
      dur: SIXTEENTH * 1.6,
      gain: 0.08,
    });
  });
  BASS.forEach((name, i) => {
    tones.push({
      wave: 'triangle',
      freq: note(name),
      at: i * SIXTEENTH * 4,
      dur: SIXTEENTH * 3.6,
      gain: 0.2,
    });
  });
  sound.play(tones);
}

/** Eating a pellet: two halves of a chomp, alternating. */
export function playChomp(sound: GameSound, second: boolean): void {
  sound.play(
    second
      ? { wave: 'triangle', freq: 560, to: 250, dur: 0.075, gain: 0.2 }
      : { wave: 'triangle', freq: 250, to: 560, dur: 0.075, gain: 0.2 },
  );
}

export function playPower(sound: GameSound): void {
  sound.play([
    { wave: 'sine', freq: 140, to: 60, dur: 0.3, gain: 0.3 },
    { wave: 'triangle', freq: 400, to: 900, dur: 0.18, gain: 0.08 },
  ]);
}

export function playEatChaser(sound: GameSound): void {
  sound.play([
    { wave: 'sawtooth', freq: 160, to: 1700, dur: 0.3, gain: 0.1 },
    { wave: 'square', freq: 900, to: 2400, at: 0.06, dur: 0.22, gain: 0.05 },
  ]);
}

export function playFruit(sound: GameSound): void {
  sound.play(
    [784, 988, 1175, 1568, 1976].map((freq, i) => ({
      wave: 'triangle' as const,
      freq,
      at: i * 0.045,
      dur: 0.12,
      gain: 0.16,
    })),
  );
}

export function playExtraLife(sound: GameSound): void {
  sound.play(
    Array.from({ length: 8 }, (_, i) => ({
      wave: 'square' as const,
      freq: i % 2 === 0 ? 1319 : 1760,
      at: i * 0.07,
      dur: 0.06,
      gain: 0.08,
    })),
  );
}

/** The Muncher is caught: a wobbling fall, then two pops as it vanishes. */
export function playDeath(sound: GameSound): void {
  const tones: Tone[] = [];
  for (let i = 0; i < 11; i++) {
    const freq = 880 * Math.pow(0.86, i);
    tones.push({
      wave: 'square',
      freq: freq * 1.15,
      to: freq * 0.8,
      at: i * 0.09,
      dur: 0.09,
      gain: 0.1,
    });
  }
  tones.push(
    { wave: 'triangle', freq: 220, to: 60, at: 1.08, dur: 0.12, gain: 0.3 },
    { wave: 'triangle', freq: 220, to: 60, at: 1.24, dur: 0.12, gain: 0.3 },
  );
  sound.play(tones);
}

export function playClear(sound: GameSound): void {
  sound.play(
    ['C5', 'E5', 'G5', 'C6', 'E6'].map((name, i) => ({
      wave: 'triangle' as const,
      freq: note(name),
      at: i * 0.07,
      dur: 0.3,
      gain: 0.14,
    })),
  );
}

export type Hum = 'siren' | 'fright' | 'eyes';

/**
 * The background sound while playing: a siren that climbs as the maze
 * empties, a warble while the chasers are frightened, and a fast whine
 * while eaten ones hurry home.
 */
export class Ambience {
  private kind: Hum | null = null;
  private voice: SustainedSound | null = null;

  constructor(private readonly sound: GameSound) {}

  /** Plays `kind` (or nothing), tuned for the time and how empty the maze is. */
  update(kind: Hum | null, time: number, progress: number): void {
    if (kind !== this.kind) {
      this.voice?.stop();
      this.kind = kind;
      this.voice =
        kind === 'siren'
          ? this.sound.sustain({ wave: 'triangle', freq: 300, gain: 0.07, attack: 0.1 })
          : kind === 'fright'
            ? this.sound.sustain({ wave: 'square', freq: 200, gain: 0.025, attack: 0.05 })
            : kind === 'eyes'
              ? this.sound.sustain({ wave: 'sawtooth', freq: 700, gain: 0.02, attack: 0.05 })
              : null;
    }
    if (!this.voice) return;
    if (kind === 'siren') {
      const base = 290 + 260 * progress;
      this.voice.set(base * (1 + 0.16 * Math.sin(time * Math.PI * 2 * (1.6 + progress))));
    } else if (kind === 'fright') {
      this.voice.set(170 + 110 * Math.abs(Math.sin(time * Math.PI * 4.5)));
    } else {
      this.voice.set(600 + 700 * ((time * 7) % 1));
    }
  }

  stop(): void {
    this.update(null, 0, 0);
  }
}
