/**
 * Game sound effects, synthesised with Web Audio the way the old consoles
 * made them: square and triangle waves, pitch sweeps and filtered noise.
 * Nothing ships as a file. Sounds follow the system volume and mute, and
 * each game's own Sound switch.
 */
import { useSettingsStore } from '@/stores/settings';

import { useGamesStore } from './store';

export type Wave = OscillatorType | 'noise';

export interface Tone {
  wave?: Wave;
  /** Start frequency in Hz; for noise, the low-pass cut-off. */
  freq: number;
  /** Sweep to this frequency over the tone. */
  to?: number;
  /** Seconds after the call to start. */
  at?: number;
  /** Seconds the tone lasts. */
  dur: number;
  /** Peak level, 0–1 (default 0.25). */
  gain?: number;
  /** Seconds to reach the peak (default 5 ms); longer is softer. */
  attack?: number;
  /** Stereo position, -1 (left) to 1 (right). */
  pan?: number;
}

/** Games sit a little below the interface sounds. */
const GAME_LEVEL = 0.5;

let context: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  // Browsers start audio suspended until the page has been interacted with.
  if (context.state === 'suspended') void context.resume().catch(() => undefined);
  return context;
}

function noise(ctx: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

function level(game: string): number {
  const { volume, muted } = useSettingsStore.getState();
  if (muted || useGamesStore.getState().muted[game]) return 0;
  return volume * GAME_LEVEL;
}

/** A source for the tone's wave, started and stopped by the caller. */
function source(ctx: AudioContext, tone: Tone, start: number, end: number) {
  if (tone.wave === 'noise') {
    const node = ctx.createBufferSource();
    node.buffer = noise(ctx);
    node.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(tone.freq, start);
    if (tone.to) filter.frequency.exponentialRampToValueAtTime(tone.to, end);
    node.connect(filter);
    return { node, out: filter };
  }
  const node = ctx.createOscillator();
  node.type = tone.wave ?? 'square';
  node.frequency.setValueAtTime(tone.freq, start);
  if (tone.to) node.frequency.exponentialRampToValueAtTime(tone.to, end);
  return { node, out: node };
}

function schedule(ctx: AudioContext, master: AudioNode, tone: Tone): void {
  const start = ctx.currentTime + (tone.at ?? 0);
  const end = start + tone.dur;
  const { node, out } = source(ctx, tone, start, end);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(tone.gain ?? 0.25, start + (tone.attack ?? 0.005));
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  let chain: AudioNode = out.connect(envelope);
  if (tone.pan) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, tone.pan));
    chain = chain.connect(panner);
  }
  chain.connect(master);
  node.start(start);
  node.stop(end + 0.02);
}

export interface SustainedSound {
  /** Changes the pitch (or noise cut-off) and level while it plays. */
  set: (freq: number, gain?: number) => void;
  stop: () => void;
}

export interface GameSound {
  /** Plays one tone, or several (use `at` to sequence them). */
  play: (tones: Tone | Tone[]) => void;
  /** Starts a sound that lasts until stopped, like an engine or a roll. */
  sustain: (tone: Omit<Tone, 'dur' | 'to' | 'at'>) => SustainedSound;
}

const SILENT: SustainedSound = { set: () => undefined, stop: () => undefined };

/** Sound for one game, named by its app id. */
export function gameSound(game: string): GameSound {
  return {
    play(tones) {
      const gain = level(game);
      if (gain === 0) return;
      const ctx = audio();
      if (!ctx) return;
      const master = ctx.createGain();
      master.gain.value = gain;
      master.connect(ctx.destination);
      for (const tone of Array.isArray(tones) ? tones : [tones]) schedule(ctx, master, tone);
    },
    sustain(tone) {
      const gain = level(game);
      const ctx = audio();
      if (gain === 0 || !ctx) return SILENT;
      const now = ctx.currentTime;
      const { node, out } = source(ctx, { ...tone, dur: 1 }, now, now + 1);
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(
        (tone.gain ?? 0.25) * gain,
        now + (tone.attack ?? 0.03),
      );
      out.connect(envelope).connect(ctx.destination);
      node.start(now);
      const param =
        node instanceof OscillatorNode ? node.frequency : (out as BiquadFilterNode).frequency;
      let stopped = false;
      return {
        set(freq, level) {
          if (stopped) return;
          param.setTargetAtTime(freq, ctx.currentTime, 0.02);
          if (level !== undefined) {
            envelope.gain.setTargetAtTime(Math.max(0.0001, level * gain), ctx.currentTime, 0.02);
          }
        },
        stop() {
          if (stopped) return;
          stopped = true;
          const t = ctx.currentTime;
          envelope.gain.cancelScheduledValues(t);
          envelope.gain.setTargetAtTime(0.0001, t, 0.03);
          node.stop(t + 0.2);
        },
      };
    },
  };
}

/** Musical note frequencies: note('A4') is 440 Hz. */
export function note(name: string): number {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!match) throw new Error(`Not a note: ${name}`);
  const steps: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const semitones = (steps[match[1] ?? 'A'] ?? 0) + accidental + (Number(match[3]) - 4) * 12;
  return 440 * 2 ** (semitones / 12);
}
