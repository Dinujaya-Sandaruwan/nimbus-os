/**
 * Interface sounds, synthesised with Web Audio so no audio files ship with
 * the app. Alert sounds announce notifications; effects accompany actions
 * such as emptying the Trash and can be turned off separately.
 */
import { useSettingsStore, type AlertSound } from '@/stores/settings';

export const ALERT_SOUNDS: { id: AlertSound; label: string }[] = [
  { id: 'chime', label: 'Chime' },
  { id: 'glass', label: 'Glass' },
  { id: 'pop', label: 'Pop' },
  { id: 'pluck', label: 'Pluck' },
  { id: 'bloop', label: 'Bloop' },
  { id: 'drop', label: 'Drop' },
];

type Effect = 'trash' | 'volume';

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  // Browsers start audio suspended until the page has been interacted with.
  if (context.state === 'suspended') void context.resume().catch(() => undefined);
  return context;
}

interface ToneOptions {
  type?: OscillatorType;
  frequency: number;
  /** Glide to this frequency over the tone. */
  to?: number;
  start?: number;
  duration: number;
  gain?: number;
}

function tone(ctx: AudioContext, out: AudioNode, options: ToneOptions): void {
  const start = ctx.currentTime + (options.start ?? 0);
  const end = start + options.duration;
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  oscillator.type = options.type ?? 'sine';
  oscillator.frequency.setValueAtTime(options.frequency, start);
  if (options.to) oscillator.frequency.exponentialRampToValueAtTime(options.to, end);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(options.gain ?? 0.3, start + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(envelope).connect(out);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

function noise(ctx: AudioContext, out: AudioNode, duration: number, gain: number): void {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Crackly noise that thins out, like paper being crumpled.
  for (let i = 0; i < length; i++) {
    const fade = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * fade * (Math.random() < 0.3 ? 1 : 0.25);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2400;
  filter.Q.value = 0.7;
  const level = ctx.createGain();
  level.gain.value = gain;
  source.connect(filter).connect(level).connect(out);
  source.start();
}

const SOUNDS: Record<AlertSound | Effect, (ctx: AudioContext, out: AudioNode) => void> = {
  chime: (ctx, out) => {
    tone(ctx, out, { frequency: 880, duration: 0.7, gain: 0.25 });
    tone(ctx, out, { frequency: 1320, start: 0.09, duration: 0.8, gain: 0.18 });
  },
  glass: (ctx, out) => {
    tone(ctx, out, { frequency: 1568, duration: 1.1, gain: 0.2 });
    tone(ctx, out, { frequency: 2349, duration: 0.9, gain: 0.1 });
    tone(ctx, out, { frequency: 3136, duration: 0.5, gain: 0.05 });
  },
  pop: (ctx, out) => tone(ctx, out, { frequency: 620, to: 180, duration: 0.09, gain: 0.45 }),
  pluck: (ctx, out) => {
    tone(ctx, out, { type: 'triangle', frequency: 660, duration: 0.35, gain: 0.35 });
    tone(ctx, out, { type: 'triangle', frequency: 990, start: 0.05, duration: 0.3, gain: 0.15 });
  },
  bloop: (ctx, out) => tone(ctx, out, { frequency: 320, to: 760, duration: 0.18, gain: 0.35 }),
  drop: (ctx, out) => tone(ctx, out, { frequency: 1250, to: 380, duration: 0.22, gain: 0.3 }),
  trash: (ctx, out) => noise(ctx, out, 0.32, 0.9),
  volume: (ctx, out) => tone(ctx, out, { frequency: 740, duration: 0.07, gain: 0.35 }),
};

/**
 * Plays a sound at the system volume. Effects respect the sound effects
 * switch; `preview` plays even when effects are off (Settings).
 */
export function playSound(name: AlertSound | Effect, options: { preview?: boolean } = {}): void {
  const settings = useSettingsStore.getState();
  if (settings.muted || settings.volume <= 0) return;
  const isEffect = name === 'trash' || name === 'volume';
  if (isEffect && !settings.soundEffects && !options.preview) return;
  const ctx = audio();
  if (!ctx) return;
  const master = ctx.createGain();
  master.gain.value = settings.volume;
  master.connect(ctx.destination);
  SOUNDS[name](ctx, master);
}

/** The user's alert sound, for notifications. */
export function playAlert(): void {
  playSound(useSettingsStore.getState().alertSound);
}
