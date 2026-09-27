/**
 * Space Rocks' sounds, all synthesised: the two-note heartbeat, the
 * engine's rumble, shots, explosions sized by what blew up, and the
 * saucers' warbling sirens. Sounds are panned to where they happen.
 */
import type { GameSound, SustainedSound } from '../engine';
import { WIDTH, type RockSize, type Saucer } from './geometry';
import { sirenPitch, sirenTone } from './saucer';

const pan = (x: number) => (x / WIDTH - 0.5) * 1.2;

const ROCK_BOOMS = [
  { freq: 1100, to: 55, dur: 0.75, gain: 0.5 },
  { freq: 1700, to: 110, dur: 0.45, gain: 0.38 },
  { freq: 2800, to: 220, dur: 0.26, gain: 0.28 },
] as const;

export class RockSounds {
  private engine: SustainedSound | null = null;
  private siren: SustainedSound | null = null;
  private sirenClock = 0;

  constructor(private readonly sound: GameSound) {}

  /** Starts or stops the engine rumble. */
  thrust(on: boolean): void {
    if (on) {
      this.engine ??= this.sound.sustain({ wave: 'noise', freq: 480, gain: 0.2, attack: 0.06 });
    } else if (this.engine) {
      this.engine.stop();
      this.engine = null;
    }
  }

  /** Keeps a saucer's siren going and warbling; null stops it. */
  saucer(saucer: Saucer | null, time: number, dt: number): void {
    if (!saucer) {
      this.siren?.stop();
      this.siren = null;
      return;
    }
    this.siren ??= this.sound.sustain(sirenTone(saucer));
    this.sirenClock += dt;
    if (this.sirenClock < 1 / 40) return;
    this.sirenClock = 0;
    this.siren.set(sirenPitch(saucer, time));
  }

  /** Stops the sounds that last; they start again when next needed. */
  silence(): void {
    this.thrust(false);
    this.saucer(null, 0, 0);
  }

  shot(x: number): void {
    this.sound.play([
      { wave: 'square', freq: 1500, to: 360, dur: 0.1, gain: 0.07, pan: pan(x) },
      { wave: 'triangle', freq: 2400, to: 900, dur: 0.05, gain: 0.05, pan: pan(x) },
    ]);
  }

  saucerShot(x: number): void {
    this.sound.play({ wave: 'square', freq: 760, to: 300, dur: 0.12, gain: 0.05, pan: pan(x) });
  }

  spawn(): void {
    this.sound.play([
      { wave: 'triangle', freq: 220, to: 660, dur: 0.25, gain: 0.12 },
      { wave: 'sine', freq: 440, to: 1320, at: 0.08, dur: 0.22, gain: 0.08 },
    ]);
  }

  /** The whoosh into hyperspace (rising) and back out (falling). */
  warp(x: number, out: boolean): void {
    this.sound.play(
      out
        ? { wave: 'sine', freq: 300, to: 2200, dur: 0.3, gain: 0.14, pan: pan(x) }
        : { wave: 'sine', freq: 2000, to: 260, dur: 0.22, gain: 0.12, pan: pan(x) },
    );
  }

  rockBoom(size: RockSize, x: number): void {
    this.sound.play({ wave: 'noise', ...ROCK_BOOMS[size], pan: pan(x) });
  }

  shipBoom(x: number): void {
    this.sound.play([
      { wave: 'noise', freq: 1600, to: 60, dur: 1.2, gain: 0.5, pan: pan(x) },
      { wave: 'sawtooth', freq: 190, to: 38, dur: 0.9, gain: 0.12 },
    ]);
  }

  saucerBoom(x: number): void {
    this.sound.play([
      { wave: 'noise', freq: 2400, to: 90, dur: 0.7, gain: 0.45, pan: pan(x) },
      { wave: 'square', freq: 900, to: 120, dur: 0.4, gain: 0.06 },
    ]);
  }

  extraShip(): void {
    this.sound.play(
      [880, 1109, 1319, 1760].map((freq, i) => ({
        wave: 'square' as const,
        freq,
        at: i * 0.07,
        dur: 0.1,
        gain: 0.08,
      })),
    );
  }

  /** One thump of the heartbeat; it alternates between two low notes. */
  beat(high: boolean): void {
    const freq = high ? 62 : 55;
    this.sound.play([
      { wave: 'sine', freq: freq * 1.6, to: freq, dur: 0.14, gain: 0.55 },
      { wave: 'square', freq, dur: 0.09, gain: 0.07 },
    ]);
  }
}
