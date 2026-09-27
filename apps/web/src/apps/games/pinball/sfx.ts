/**
 * The table's sounds, synthesised: solenoid clacks for the flippers and
 * slings, pops for the bumpers, bell dings for the rollovers, the ball's
 * roll, and chimes for awards. `pan` places each where it happens.
 */
import { note, type GameSound, type SustainedSound } from '../engine';
import { WIDTH } from './table';

const panAt = (x: number) => (x / WIDTH) * 1.6 - 0.8;

export class TableSounds {
  private roll: SustainedSound | null = null;

  constructor(private readonly sound: GameSound) {}

  flipper(x: number, up: boolean): void {
    const pan = panAt(x);
    this.sound.play(
      up
        ? [
            { wave: 'noise', freq: 2600, to: 400, dur: 0.05, gain: 0.3, pan },
            { wave: 'square', freq: 120, to: 60, dur: 0.06, gain: 0.16, pan },
          ]
        : { wave: 'noise', freq: 900, to: 300, dur: 0.035, gain: 0.12, pan },
    );
  }

  bumper(x: number): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'sine', freq: 190, to: 70, dur: 0.12, gain: 0.45, pan },
      { wave: 'noise', freq: 4000, to: 800, dur: 0.05, gain: 0.25, pan },
      { wave: 'square', freq: 880, to: 440, dur: 0.05, gain: 0.06, pan },
    ]);
  }

  sling(x: number): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'noise', freq: 3200, to: 600, dur: 0.06, gain: 0.32, pan },
      { wave: 'triangle', freq: 320, to: 140, dur: 0.07, gain: 0.25, pan },
    ]);
  }

  /** A ball against a rubber or rail, louder the harder it hit. */
  knock(x: number, speed: number): void {
    const gain = Math.min(0.2, speed / 5000);
    if (gain < 0.03) return;
    this.sound.play({ wave: 'noise', freq: 1400, to: 500, dur: 0.03, gain, pan: panAt(x) });
  }

  target(x: number): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'noise', freq: 2400, to: 900, dur: 0.04, gain: 0.3, pan },
      { wave: 'square', freq: 520, to: 300, dur: 0.05, gain: 0.1, pan },
    ]);
  }

  bankDown(): void {
    this.sound.play(
      ['C5', 'E5', 'G5'].map((name, i) => ({
        wave: 'triangle' as const,
        freq: note(name),
        at: i * 0.07,
        dur: 0.18,
        gain: 0.22,
      })),
    );
  }

  rollover(x: number): void {
    const pan = panAt(x);
    this.sound.play([
      { wave: 'sine', freq: 1568, dur: 0.35, gain: 0.2, pan },
      { wave: 'sine', freq: 2349, dur: 0.25, gain: 0.08, pan },
    ]);
  }

  spinner(): void {
    this.sound.play({ wave: 'triangle', freq: 1200, to: 900, dur: 0.02, gain: 0.1, pan: -0.8 });
  }

  saucer(): void {
    this.sound.play([
      { wave: 'sine', freq: 140, to: 50, dur: 0.18, gain: 0.4, pan: 0.5 },
      { wave: 'noise', freq: 900, to: 200, dur: 0.12, gain: 0.2, pan: 0.5 },
    ]);
  }

  eject(): void {
    this.sound.play([
      { wave: 'noise', freq: 3000, to: 500, dur: 0.07, gain: 0.35, pan: 0.5 },
      { wave: 'square', freq: 90, to: 50, dur: 0.08, gain: 0.2, pan: 0.5 },
    ]);
  }

  launch(power: number): void {
    this.sound.play([
      { wave: 'noise', freq: 600, to: 3000, dur: 0.12, gain: 0.15 + power * 0.2, pan: 0.8 },
      { wave: 'sine', freq: 110, to: 60, dur: 0.1, gain: 0.3, pan: 0.8 },
    ]);
  }

  drain(): void {
    this.sound.play([
      { wave: 'sawtooth', freq: 440, to: 55, dur: 0.7, gain: 0.14 },
      { wave: 'sawtooth', freq: 445, to: 56, dur: 0.7, gain: 0.1 },
    ]);
  }

  bonusTick(): void {
    this.sound.play({ wave: 'square', freq: 1320, dur: 0.03, gain: 0.08 });
  }

  save(): void {
    this.sound.play(
      ['G4', 'C5', 'E5', 'G5', 'C6'].map((name, i) => ({
        wave: 'square' as const,
        freq: note(name),
        at: i * 0.06,
        dur: 0.12,
        gain: 0.1,
      })),
    );
  }

  /** A short fanfare for a completed mission or an extra ball. */
  fanfare(): void {
    const notes: [string, number, number][] = [
      ['C5', 0, 0.12],
      ['E5', 0.12, 0.12],
      ['G5', 0.24, 0.12],
      ['C6', 0.36, 0.5],
    ];
    this.sound.play(
      notes.flatMap(([name, at, dur]) => [
        { wave: 'square' as const, freq: note(name), at, dur, gain: 0.12 },
        { wave: 'triangle' as const, freq: note(name) / 2, at, dur, gain: 0.18 },
      ]),
    );
  }

  skillShot(): void {
    this.sound.play(
      [0, 1, 2, 3, 4, 5].map((i) => ({
        wave: 'square' as const,
        freq: 600 * 2 ** (i / 4),
        at: i * 0.045,
        dur: 0.08,
        gain: 0.1,
      })),
    );
  }

  nudge(): void {
    this.sound.play({ wave: 'sine', freq: 70, to: 40, dur: 0.15, gain: 0.4 });
  }

  tilt(): void {
    this.sound.play([
      { wave: 'sawtooth', freq: 90, dur: 0.9, gain: 0.16 },
      { wave: 'square', freq: 93, dur: 0.9, gain: 0.08 },
    ]);
  }

  /** The ball rumbling across the playfield, louder the faster it goes. */
  rolling(speed: number): void {
    const level = Math.min(1, speed / 1800);
    if (level < 0.02) {
      this.roll?.set(180, 0.0001);
      return;
    }
    this.roll ??= this.sound.sustain({ wave: 'noise', freq: 200, gain: 0.0001 });
    this.roll.set(160 + level * 420, level * 0.16);
  }

  quiet(): void {
    this.roll?.stop();
    this.roll = null;
  }
}
