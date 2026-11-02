/**
 * Loudness as ITU-R BS.1770 measures it, in LUFS: the sound K-weighted
 * (a high shelf for how the head hears and a high-pass for rumble), its
 * power kept per 100 ms, and a stretch's loudness read from overlapping
 * 400 ms blocks, gated to leave out silence and quiet passages.
 */

/** Power slices per second: 100 ms each, a quarter of a gating block. */
export const POWER_RATE = 10;
const BLOCK_SLICES = 4;
const ABSOLUTE_GATE = -70;
const RELATIVE_GATE = -10;

type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** The two K-weighting filters at `sampleRate`, as libebur128 derives them. */
export function kWeighting(sampleRate: number): [Biquad, Biquad] {
  let f0 = 1681.974450955533;
  const gain = 3.999843853973347;
  let q = 0.7071752369554196;
  let k = Math.tan((Math.PI * f0) / sampleRate);
  const vh = 10 ** (gain / 20);
  const vb = vh ** 0.4996667741545416;
  let a0 = 1 + k / q + k * k;
  const shelf: Biquad = [
    (vh + (vb * k) / q + k * k) / a0,
    (2 * (k * k - vh)) / a0,
    (vh - (vb * k) / q + k * k) / a0,
    (2 * (k * k - 1)) / a0,
    (1 - k / q + k * k) / a0,
  ];
  f0 = 38.13547087602444;
  q = 0.5003270373238773;
  k = Math.tan((Math.PI * f0) / sampleRate);
  a0 = 1 + k / q + k * k;
  const highpass: Biquad = [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
  return [shelf, highpass];
}

/** Runs samples through one biquad, carrying its state from call to call. */
function filter(stage: Biquad, state: Float64Array, input: Float32Array, output: Float32Array) {
  const [b0, b1, b2, a1, a2] = stage;
  let [x1 = 0, x2 = 0, y1 = 0, y2 = 0] = state;
  for (let i = 0; i < input.length; i++) {
    const x = input[i] ?? 0;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    output[i] = y;
  }
  state.set([x1, x2, y1, y2]);
}

/**
 * Collects a file's K-weighted power, 100 ms at a time, as its decoded
 * samples arrive in order. Channels count equally, as left and right do.
 */
export class LoudnessMeter {
  readonly power: Float32Array;
  private readonly sums: Float64Array;
  private readonly counts: Float64Array;
  private readonly stages: [Biquad, Biquad];
  private readonly states: Float64Array[][];
  private scratch = new Float32Array(0);

  constructor(
    channels: number,
    private readonly sampleRate: number,
    duration: number,
  ) {
    const length = Math.max(1, Math.ceil(duration * POWER_RATE));
    this.power = new Float32Array(length);
    this.sums = new Float64Array(length);
    this.counts = new Float64Array(length);
    this.stages = kWeighting(sampleRate);
    this.states = Array.from({ length: channels }, () => [
      new Float64Array(4),
      new Float64Array(4),
    ]);
  }

  /** Adds samples, one array per channel, starting `start` seconds in. */
  add(data: readonly Float32Array[], start: number): void {
    const perSlice = this.sampleRate / POWER_RATE;
    const offset = Math.round(start * this.sampleRate);
    for (const [c, samples] of data.entries()) {
      const state = this.states[c];
      if (!state?.[0] || !state[1]) continue;
      if (this.scratch.length < samples.length) this.scratch = new Float32Array(samples.length);
      const weighted = this.scratch.subarray(0, samples.length);
      filter(this.stages[0], state[0], samples, weighted);
      filter(this.stages[1], state[1], weighted, weighted);
      for (let i = 0; i < samples.length; i++) {
        const slice = Math.floor((offset + i) / perSlice);
        if (slice < 0 || slice >= this.sums.length) continue;
        const value = weighted[i] ?? 0;
        this.sums[slice] = (this.sums[slice] ?? 0) + value * value;
        // Channels sum, so only the first counts samples.
        if (c === 0) this.counts[slice] = (this.counts[slice] ?? 0) + 1;
      }
    }
  }

  /** Mean power per slice, summed over channels. */
  finish(): Float32Array {
    for (let i = 0; i < this.power.length; i++) {
      const count = this.counts[i] ?? 0;
      this.power[i] = count ? (this.sums[i] ?? 0) / count : 0;
    }
    return this.power;
  }
}

const lufs = (power: number) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);

/**
 * The gated loudness of `from` to `to` seconds, in LUFS; -Infinity when
 * it's all silence. Stretches shorter than a block are read as one.
 */
export function integratedLoudness(
  power: Float32Array,
  from: number,
  to: number,
  rate = POWER_RATE,
): number {
  const first = Math.max(0, Math.floor(from * rate));
  const last = Math.min(power.length, Math.ceil(to * rate));
  if (last <= first) return -Infinity;
  const blocks: number[] = [];
  const size = Math.min(BLOCK_SLICES, last - first);
  for (let start = first; start + size <= last; start++) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += power[i] ?? 0;
    blocks.push(sum / size);
  }
  const loud = blocks.filter((z) => lufs(z) > ABSOLUTE_GATE);
  if (!loud.length) return -Infinity;
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const gate = lufs(mean(loud)) + RELATIVE_GATE;
  const kept = loud.filter((z) => lufs(z) > gate);
  return lufs(mean(kept.length ? kept : loud));
}

/** The loudness of each 100 ms slice in LUFS, for finding where there's sound. */
export function sliceLoudness(power: Float32Array, index: number): number {
  return lufs(power[index] ?? 0);
}
