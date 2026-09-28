/**
 * What Lumetri Scopes measure in a frame, as counts: how many pixels land
 * at each level of each column (waveform and parade), at each hue and
 * strength (vectorscope, BT.709 YUV) and at each level (histogram).
 */
import type { FrameSample } from '../../shared/render/program-feed';

/** Rows of a waveform: one per 8-bit level, 255 (100 IRE) at the top. */
export const LEVELS = 256;

export type Channel = 0 | 1 | 2 | 'luma';

/** BT.709 luma of 0–255 components. */
export const luma = (r: number, g: number, b: number): number =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

/** BT.709 colour difference of 0–1 components, each from -0.5 to 0.5. */
export function uv(r: number, g: number, b: number): [number, number] {
  return [-0.1146 * r - 0.3854 * g + 0.5 * b, 0.5 * r - 0.4542 * g - 0.0458 * b];
}

const valueOf = (p: Uint8ClampedArray, i: number, channel: Channel): number =>
  channel === 'luma' ? luma(p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0) : (p[i + channel] ?? 0);

/** Pixels per column and level, `columns` across and LEVELS down, top row first. */
export function waveformCounts(
  sample: FrameSample,
  channel: Channel,
  columns: number,
): Uint32Array {
  const { pixels, width, height } = sample;
  const counts = new Uint32Array(columns * LEVELS);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const column = Math.floor((x * columns) / width);
      const level = Math.round(valueOf(pixels, (y * width + x) * 4, channel));
      const row = LEVELS - 1 - Math.min(LEVELS - 1, Math.max(0, level));
      counts[row * columns + column] = (counts[row * columns + column] ?? 0) + 1;
    }
  }
  return counts;
}

/** Where a 0–1 colour falls on a vectorscope `size` across: centre is grey, the rim 100% saturation. */
export function vectorPosition(r: number, g: number, b: number, size: number): [number, number] {
  const [u, v] = uv(r, g, b);
  // ±0.5 reaches 90% of the radius, leaving room for the graticule's edge.
  return [size / 2 + u * size * 0.9, size / 2 - v * size * 0.9];
}

/** Pixels per point of a `size`² vectorscope, with the summed colour of those pixels. */
export function vectorCounts(
  sample: FrameSample,
  size: number,
): { counts: Uint32Array; colors: Float32Array } {
  const { pixels, width, height } = sample;
  const counts = new Uint32Array(size * size);
  const colors = new Float32Array(size * size * 3);
  for (let i = 0; i < width * height * 4; i += 4) {
    const r = (pixels[i] ?? 0) / 255;
    const g = (pixels[i + 1] ?? 0) / 255;
    const b = (pixels[i + 2] ?? 0) / 255;
    const [px, py] = vectorPosition(r, g, b, size);
    const x = Math.min(size - 1, Math.max(0, Math.floor(px)));
    const y = Math.min(size - 1, Math.max(0, Math.floor(py)));
    const at = y * size + x;
    counts[at] = (counts[at] ?? 0) + 1;
    colors[at * 3] = (colors[at * 3] ?? 0) + r;
    colors[at * 3 + 1] = (colors[at * 3 + 1] ?? 0) + g;
    colors[at * 3 + 2] = (colors[at * 3 + 2] ?? 0) + b;
  }
  return { counts, colors };
}

export interface Histogram {
  red: Uint32Array;
  green: Uint32Array;
  blue: Uint32Array;
  luma: Uint32Array;
}

/** Pixels per 8-bit level of each channel and of luma. */
export function histogramCounts(sample: FrameSample): Histogram {
  const { pixels, width, height } = sample;
  const bins = (): Uint32Array => new Uint32Array(LEVELS);
  const h: Histogram = { red: bins(), green: bins(), blue: bins(), luma: bins() };
  const add = (bin: Uint32Array, level: number) => {
    const at = Math.min(LEVELS - 1, Math.max(0, Math.round(level)));
    bin[at] = (bin[at] ?? 0) + 1;
  };
  for (let i = 0; i < width * height * 4; i += 4) {
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    add(h.red, r);
    add(h.green, g);
    add(h.blue, b);
    add(h.luma, luma(r, g, b));
  }
  return h;
}

/** The 75% colour-bar targets a vectorscope marks, as Premiere's does. */
export const VECTOR_TARGETS: readonly { label: string; rgb: readonly [number, number, number] }[] =
  [
    { label: 'R', rgb: [0.75, 0, 0] },
    { label: 'Mg', rgb: [0.75, 0, 0.75] },
    { label: 'B', rgb: [0, 0, 0.75] },
    { label: 'Cy', rgb: [0, 0.75, 0.75] },
    { label: 'G', rgb: [0, 0.75, 0] },
    { label: 'Yl', rgb: [0.75, 0.75, 0] },
  ];
