/** Small pieces the audio effects are built from. */

/** Moves an audio parameter to `value` by context time `when`, or at once for 0. */
export function ramp(param: AudioParam, value: number, when: number): void {
  if (!Number.isFinite(value)) return;
  if (when <= 0) param.value = value;
  else param.linearRampToValueAtTime(value, when);
}

/** Sets a parameter that shouldn't glide, e.g. a filter's switch. */
export function jump(param: AudioParam, value: number, when: number): void {
  if (!Number.isFinite(value)) return;
  if (when <= 0) param.value = value;
  else param.setValueAtTime(value, when);
}

/** A gain that always carries two channels, spreading mono to both sides. */
export function stereo(context: BaseAudioContext, gain = 1): GainNode {
  const node = context.createGain();
  node.channelCount = 2;
  node.channelCountMode = 'explicit';
  node.gain.value = gain;
  return node;
}

/** A dB setting between `min` and `max`, as the Effect Controls panel shows it. */
export function db(key: string, name: string, fallback: number, min = -96, max = 24) {
  return {
    key,
    name,
    kind: 'number' as const,
    default: fallback,
    min: Math.max(min, -60),
    max,
    hardMin: min,
    hardMax: max,
    step: 0.1,
    unit: 'dB',
  };
}

/** A frequency setting in Hz. */
export function hz(key: string, name: string, fallback: number) {
  return {
    key,
    name,
    kind: 'number' as const,
    default: fallback,
    min: 20,
    max: 20000,
    hardMin: 20,
    hardMax: 20000,
    step: 1,
    unit: 'Hz',
  };
}

/** A percentage from 0 to 100. */
export function percent(key: string, name: string, fallback: number) {
  return {
    key,
    name,
    kind: 'number' as const,
    default: fallback,
    min: 0,
    max: 100,
    hardMin: 0,
    hardMax: 100,
    step: 1,
    unit: '%',
  };
}

/** A dry/wet pair that `mix` (0 to 1 wet) crossfades. */
export function dryWet(context: BaseAudioContext) {
  const input = stereo(context);
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  input.connect(dry);
  dry.connect(output);
  wet.connect(output);
  return {
    input,
    output,
    wet,
    mix: (amount: number, when: number) => {
      const wetness = Math.max(0, Math.min(1, amount));
      ramp(dry.gain, 1 - wetness, when);
      ramp(wet.gain, wetness, when);
    },
  };
}
