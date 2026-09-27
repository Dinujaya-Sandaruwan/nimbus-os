/**
 * Histograms, and the automatic corrections that read them (Auto Tone,
 * Auto Contrast, Auto Color and Equalize).
 */
import {
  DEFAULT_LEVELS,
  defaultAdjustment,
  type Adjustment,
  type LevelsChannel,
} from './adjustments';
import { luminance } from './color';
import type { Pixels } from './pixels';

export interface Histogram {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  /** Perceived brightness. */
  luminosity: Uint32Array;
  /** Pixels counted: transparent ones are left out. */
  count: number;
}

/** Counts each level in each channel; `step` > 1 samples every nth pixel. */
export function histogram(pixels: Pixels, step = 1): Histogram {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luminosity = new Uint32Array(256);
  const { data } = pixels;
  let count = 0;
  const stride = Math.max(1, Math.floor(step)) * 4;
  for (let i = 0; i < data.length; i += stride) {
    if ((data[i + 3] ?? 0) === 0) continue;
    const rv = data[i] ?? 0;
    const gv = data[i + 1] ?? 0;
    const bv = data[i + 2] ?? 0;
    r[rv] = (r[rv] ?? 0) + 1;
    g[gv] = (g[gv] ?? 0) + 1;
    b[bv] = (b[bv] ?? 0) + 1;
    const l = Math.round(luminance(rv, gv, bv));
    luminosity[l] = (luminosity[l] ?? 0) + 1;
    count++;
  }
  return { r, g, b, luminosity, count };
}

export interface HistogramStats {
  mean: number;
  median: number;
  deviation: number;
  count: number;
}

export function histogramStats(levels: Uint32Array): HistogramStats {
  let count = 0;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    const n = levels[i] ?? 0;
    count += n;
    sum += n * i;
  }
  if (!count) return { mean: 0, median: 0, deviation: 0, count: 0 };
  const mean = sum / count;
  let variance = 0;
  let seen = 0;
  let median = -1;
  for (let i = 0; i < 256; i++) {
    const n = levels[i] ?? 0;
    variance += n * (i - mean) * (i - mean);
    seen += n;
    if (median < 0 && seen >= count / 2) median = i;
  }
  return { mean, median, deviation: Math.sqrt(variance / count), count };
}

/**
 * The darkest and lightest levels once `clip` (a fraction) of the pixels
 * at each end are ignored, so a few stray pixels don't decide.
 */
export function clippedRange(levels: Uint32Array, clip = 0.001): [number, number] {
  let count = 0;
  for (let i = 0; i < 256; i++) count += levels[i] ?? 0;
  if (!count) return [0, 255];
  const limit = count * clip;
  let low = 0;
  let seen = 0;
  while (low < 255 && seen + (levels[low] ?? 0) <= limit) seen += levels[low++] ?? 0;
  let high = 255;
  seen = 0;
  while (high > 0 && seen + (levels[high] ?? 0) <= limit) seen += levels[high--] ?? 0;
  if (high <= low) return [0, 255];
  return [low, high];
}

function levelsFor([low, high]: [number, number], gamma = 1): LevelsChannel {
  return { ...DEFAULT_LEVELS, inputBlack: low, inputWhite: high, gamma };
}

/** Stretches all channels together, so colours don't shift. */
export function autoContrast(h: Histogram): Adjustment {
  const [rl, rh] = clippedRange(h.r);
  const [gl, gh] = clippedRange(h.g);
  const [bl, bh] = clippedRange(h.b);
  const adjustment = defaultAdjustment('levels');
  if (adjustment.kind === 'levels') {
    adjustment.channels.rgb = levelsFor([Math.min(rl, gl, bl), Math.max(rh, gh, bh)]);
  }
  return adjustment;
}

/** Stretches each channel on its own, which also removes colour casts. */
export function autoTone(h: Histogram): Adjustment {
  const adjustment = defaultAdjustment('levels');
  if (adjustment.kind === 'levels') {
    adjustment.channels.r = levelsFor(clippedRange(h.r));
    adjustment.channels.g = levelsFor(clippedRange(h.g));
    adjustment.channels.b = levelsFor(clippedRange(h.b));
  }
  return adjustment;
}

/**
 * Auto Tone, then gammas that bring each channel's average to the same
 * middle grey, to neutralise the midtones as well.
 */
export function autoColor(h: Histogram): Adjustment {
  const adjustment = autoTone(h);
  if (adjustment.kind !== 'levels') return adjustment;
  const channels = [
    [h.r, adjustment.channels.r],
    [h.g, adjustment.channels.g],
    [h.b, adjustment.channels.b],
  ] as const;
  const means = channels.map(([levels, level]) => {
    const { mean } = histogramStats(levels);
    const range = Math.max(1, level.inputWhite - level.inputBlack);
    return Math.min(0.99, Math.max(0.01, (mean - level.inputBlack) / range));
  });
  const target = means.reduce((a, b) => a + b, 0) / means.length;
  channels.forEach(([, level], i) => {
    const mean = means[i] ?? 0.5;
    // mean^(1/gamma) = target.
    level.gamma = Math.min(9.99, Math.max(0.1, Math.log(mean) / Math.log(target)));
  });
  return adjustment;
}

/** Spreads brightness evenly over all levels, in place. */
export function equalize(pixels: Pixels): Pixels {
  const { luminosity, count } = histogram(pixels);
  if (!count) return pixels;
  const cdf = new Float64Array(256);
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += luminosity[i] ?? 0;
    cdf[i] = sum / count;
  }
  let first = 0;
  while (first < 255 && (cdf[first] ?? 0) === 0) first++;
  const floor = cdf[first] ?? 0;
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const l = luminance(r, g, b);
    const target = (((cdf[Math.round(l)] ?? 0) - floor) / Math.max(1e-9, 1 - floor)) * 255;
    // Scale the colour to its new brightness, keeping its hue.
    if (l < 0.5) {
      data[i] = data[i + 1] = data[i + 2] = target;
    } else {
      const k = target / l;
      data[i] = r * k;
      data[i + 1] = g * k;
      data[i + 2] = b * k;
    }
  }
  return pixels;
}
