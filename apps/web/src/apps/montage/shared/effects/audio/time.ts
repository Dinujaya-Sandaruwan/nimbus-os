/**
 * Effects in time: Delay with feedback, Reverb from a generated room
 * impulse, and a Pitch Shifter made of two crossfaded delay lines whose
 * delay sweeps, which shifts pitch without changing speed.
 */
import { num, type EffectDef, type ParamDef } from '../types';
import { dryWet, percent, ramp, stereo } from './nodes';

const seconds = (key: string, name: string, fallback: number, max: number): ParamDef => ({
  key,
  name,
  kind: 'number',
  default: fallback,
  min: 0,
  max,
  hardMin: 0,
  hardMax: max,
  step: 0.01,
  unit: 's',
});

export const DELAY: EffectDef = {
  type: 'delay',
  name: 'Delay',
  category: 'audio',
  group: 'Delay and Echo',
  params: [
    seconds('time', 'Delay', 0.5, 2),
    percent('feedback', 'Feedback', 30),
    percent('mix', 'Mix', 30),
  ],
  audio: (context) => {
    const { input, output, wet, mix } = dryWet(context);
    const delay = context.createDelay(2);
    const feedback = context.createGain();
    input.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    return {
      input,
      output,
      set(values, when) {
        ramp(delay.delayTime, Math.max(0.001, num(values, 'time', 0.5)), when);
        ramp(feedback.gain, Math.min(0.95, num(values, 'feedback', 30) / 100), when);
        mix(num(values, 'mix', 30) / 100, when);
      },
    };
  },
};

/** A seeded stream of noise, so a reverb sounds the same every time it's built. */
function noise(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 0xffffffff) * 2 - 1;
  };
}

/** A stereo room impulse that falls 60 dB over `decay` seconds, darker as it fades. */
export function roomImpulse(
  context: BaseAudioContext,
  decay: number,
  damping: number,
): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.round(rate * decay));
  const buffer = context.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    const next = noise(channel + 1);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const envelope = Math.exp((-6.9 * t) / decay);
      // A one-pole lowpass that closes as the tail goes on.
      const smoothing = Math.min(0.98, damping * (t / decay));
      low = low * smoothing + next() * (1 - smoothing);
      data[i] = low * envelope;
    }
  }
  return buffer;
}

export const REVERB: EffectDef = {
  type: 'reverb',
  name: 'Reverb',
  category: 'audio',
  group: 'Reverb',
  params: [
    { ...seconds('decay', 'Decay', 2, 10), min: 0.1, hardMin: 0.1, animatable: false },
    { ...percent('damping', 'Damping', 50), animatable: false },
    percent('mix', 'Mix', 25),
  ],
  audio: (context) => {
    const { input, output, wet, mix } = dryWet(context);
    const convolver = context.createConvolver();
    input.connect(convolver);
    convolver.connect(wet);
    let room = '';
    return {
      input,
      output,
      set(values, when) {
        const decay = Math.max(0.1, num(values, 'decay', 2));
        const damping = num(values, 'damping', 50) / 100;
        const key = `${String(decay)}:${String(damping)}`;
        if (key !== room) {
          convolver.buffer = roomImpulse(context, decay, damping);
          room = key;
        }
        mix(num(values, 'mix', 25) / 100, when);
      },
    };
  },
};

/** Seconds each delay line sweeps over; the two lines run half of it apart. */
const WINDOW = 0.1;

/** One period of a delay sweep: rising from 0 to 1 (pitch down) or falling (pitch up). */
function sweep(context: BaseAudioContext, up: boolean): AudioBuffer {
  const length = Math.round(WINDOW * context.sampleRate);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = up ? (length - i) / length : i / length;
  return buffer;
}

/**
 * The crossfade that hides each delay line's jump back: a Hann window,
 * so the two lines half a window apart always add up to 1.
 */
export function hann(length: number): Float32Array<ArrayBuffer> {
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) data[i] = Math.sin((Math.PI * i) / length) ** 2;
  return data;
}

function window(context: BaseAudioContext): AudioBuffer {
  const length = Math.round(WINDOW * context.sampleRate);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(hann(length), 0);
  return buffer;
}

/**
 * How deep the delay sweep must be for `semitones` of shift: the pitch
 * ratio is 1 minus the sweep's slope (depth over the window).
 */
export function sweepDepth(semitones: number): { depth: number; up: boolean } {
  const ratio = 2 ** (semitones / 12);
  return { depth: Math.abs(1 - ratio) * WINDOW, up: ratio > 1 };
}

export const PITCH_SHIFTER: EffectDef = {
  type: 'pitch-shifter',
  name: 'Pitch Shifter',
  category: 'audio',
  group: 'Time and Pitch',
  params: [
    {
      key: 'semitones',
      name: 'Semitones',
      kind: 'number',
      default: 0,
      min: -12,
      max: 12,
      hardMin: -12,
      hardMax: 12,
      step: 1,
    },
    {
      key: 'cents',
      name: 'Cents',
      kind: 'number',
      default: 0,
      min: -100,
      max: 100,
      hardMin: -100,
      hardMax: 100,
      step: 1,
    },
  ],
  audio: (context) => {
    const input = stereo(context);
    const output = context.createGain();
    // The shifted lines, and the untouched sound for when there's no shift.
    const shifted = context.createGain();
    const bypass = context.createGain();
    shifted.connect(output);
    bypass.connect(output);
    input.connect(bypass);
    const down = sweep(context, false);
    const up = sweep(context, true);
    const fade = window(context);
    const sources: AudioBufferSourceNode[] = [];
    const loop = (buffer: AudioBuffer, target: AudioNode | AudioParam) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      if (target instanceof AudioParam) source.connect(target);
      else source.connect(target);
      sources.push(source);
      return source;
    };
    // Two lines half a window apart, each with a sweep for each direction.
    const lines = [0, 1].map(() => {
      const delay = context.createDelay(1);
      const depth = context.createGain();
      const downGain = context.createGain();
      const upGain = context.createGain();
      const level = context.createGain();
      level.gain.value = 0;
      downGain.connect(depth);
      upGain.connect(depth);
      depth.connect(delay.delayTime);
      input.connect(delay);
      delay.connect(level);
      level.connect(shifted);
      return { delay, depth, downGain, upGain, level };
    });
    const start = context.currentTime + 0.01;
    lines.forEach((line, index) => {
      const at = start + (index * WINDOW) / 2;
      loop(down, line.downGain).start(at);
      loop(up, line.upGain).start(at);
      loop(fade, line.level.gain).start(at);
    });
    return {
      input,
      output,
      set(values, when) {
        const semitones = num(values, 'semitones') + num(values, 'cents') / 100;
        const { depth, up: rising } = sweepDepth(semitones);
        const shifting = Math.abs(semitones) > 0.001;
        // Unshifted, the lines would still colour the sound; let it straight through instead.
        ramp(bypass.gain, shifting ? 0 : 1, when);
        ramp(shifted.gain, shifting ? 1 : 0, when);
        for (const line of lines) {
          ramp(line.depth.gain, depth, when);
          ramp(line.downGain.gain, rising ? 0 : 1, when);
          ramp(line.upGain.gain, rising ? 1 : 0, when);
        }
      },
      dispose() {
        for (const source of sources) {
          try {
            source.stop();
          } catch {
            // Already stopped.
          }
        }
      },
    };
  },
};

export const TIME_EFFECTS: readonly EffectDef[] = [DELAY, REVERB, PITCH_SHIFTER];
