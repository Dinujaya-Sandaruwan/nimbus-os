/**
 * Gradients: colour stops, lookup tables made from them, and gradients
 * drawn across an area in the five shapes image editors offer.
 */
import type { RGB } from './color';
import { createPixels, type Pixels, type Point } from './pixels';

export interface GradientStop {
  /** Position along the gradient, 0–1. */
  offset: number;
  color: RGB;
  /** 0–1. */
  alpha: number;
}

export type GradientShape = 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';

export const GRADIENT_SHAPES: { id: GradientShape; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'radial', label: 'Radial' },
  { id: 'angle', label: 'Angle' },
  { id: 'reflected', label: 'Reflected' },
  { id: 'diamond', label: 'Diamond' },
];

export function twoColorStops(from: RGB, to: RGB): GradientStop[] {
  return [
    { offset: 0, color: from, alpha: 1 },
    { offset: 1, color: to, alpha: 1 },
  ];
}

export function fadeStops(color: RGB): GradientStop[] {
  return [
    { offset: 0, color, alpha: 1 },
    { offset: 1, color, alpha: 0 },
  ];
}

/** Ready-made gradients offered next to the foreground/background ones. */
export const GRADIENT_PRESETS: { name: string; stops: GradientStop[] }[] = [
  {
    name: 'Spectrum',
    stops: [
      { offset: 0, color: { r: 255, g: 0, b: 0 }, alpha: 1 },
      { offset: 0.17, color: { r: 255, g: 255, b: 0 }, alpha: 1 },
      { offset: 0.33, color: { r: 0, g: 255, b: 0 }, alpha: 1 },
      { offset: 0.5, color: { r: 0, g: 255, b: 255 }, alpha: 1 },
      { offset: 0.67, color: { r: 0, g: 0, b: 255 }, alpha: 1 },
      { offset: 0.83, color: { r: 255, g: 0, b: 255 }, alpha: 1 },
      { offset: 1, color: { r: 255, g: 0, b: 0 }, alpha: 1 },
    ],
  },
  {
    name: 'Sunset',
    stops: [
      { offset: 0, color: { r: 46, g: 16, b: 101 }, alpha: 1 },
      { offset: 0.5, color: { r: 232, g: 62, b: 90 }, alpha: 1 },
      { offset: 1, color: { r: 255, g: 196, b: 87 }, alpha: 1 },
    ],
  },
  {
    name: 'Ocean',
    stops: [
      { offset: 0, color: { r: 3, g: 25, b: 64 }, alpha: 1 },
      { offset: 0.55, color: { r: 0, g: 128, b: 170 }, alpha: 1 },
      { offset: 1, color: { r: 178, g: 240, b: 232 }, alpha: 1 },
    ],
  },
  {
    name: 'Copper',
    stops: [
      { offset: 0, color: { r: 38, g: 20, b: 10 }, alpha: 1 },
      { offset: 0.6, color: { r: 184, g: 106, b: 60 }, alpha: 1 },
      { offset: 1, color: { r: 255, g: 222, b: 184 }, alpha: 1 },
    ],
  },
  {
    name: 'Chrome',
    stops: [
      { offset: 0, color: { r: 40, g: 44, b: 52 }, alpha: 1 },
      { offset: 0.48, color: { r: 235, g: 240, b: 245 }, alpha: 1 },
      { offset: 0.52, color: { r: 90, g: 80, b: 70 }, alpha: 1 },
      { offset: 1, color: { r: 250, g: 245, b: 235 }, alpha: 1 },
    ],
  },
];

/**
 * The gradient sampled at `size` evenly spaced positions, as RGBA bytes.
 * Stops are sorted; before the first and after the last the end colours hold.
 */
export function gradientLut(input: GradientStop[], size = 256): Uint8ClampedArray {
  const stops = [...input].sort((a, b) => a.offset - b.offset);
  const lut = new Uint8ClampedArray(size * 4);
  if (!stops.length) return lut;
  let k = 0;
  for (let i = 0; i < size; i++) {
    const t = size === 1 ? 0 : i / (size - 1);
    while (k < stops.length - 1 && t > (stops[k + 1]?.offset ?? 1)) k++;
    const a = stops[k];
    const b = stops[Math.min(k + 1, stops.length - 1)];
    if (!a || !b) continue;
    const f =
      t <= a.offset ? 0 : t >= b.offset ? 1 : (t - a.offset) / (b.offset - a.offset || 1);
    const o = i * 4;
    lut[o] = a.color.r + (b.color.r - a.color.r) * f;
    lut[o + 1] = a.color.g + (b.color.g - a.color.g) * f;
    lut[o + 2] = a.color.b + (b.color.b - a.color.b) * f;
    lut[o + 3] = (a.alpha + (b.alpha - a.alpha) * f) * 255;
  }
  return lut;
}

export function reverseStops(stops: GradientStop[]): GradientStop[] {
  return stops.map((s) => ({ ...s, offset: 1 - s.offset })).sort((a, b) => a.offset - b.offset);
}

/** Where along a gradient from `start` to `end` the point (x, y) falls, 0–1. */
export function gradientPosition(
  shape: GradientShape,
  start: Point,
  end: Point,
  x: number,
  y: number,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const px = x - start.x;
  const py = y - start.y;
  switch (shape) {
    case 'linear':
      return (px * dx + py * dy) / (length * length);
    case 'reflected':
      return Math.abs((px * dx + py * dy) / (length * length));
    case 'radial':
      return Math.hypot(px, py) / length;
    case 'diamond': {
      // Distance in the gradient's own axes, with the largest one winning.
      const ux = dx / length;
      const uy = dy / length;
      const along = Math.abs(px * ux + py * uy);
      const across = Math.abs(-px * uy + py * ux);
      return Math.max(along, across) / length;
    }
    case 'angle': {
      const angle = Math.atan2(py, px) - Math.atan2(dy, dx);
      const turns = angle / (2 * Math.PI);
      return 1 - (turns - Math.floor(turns));
    }
  }
}

export interface GradientOptions {
  shape: GradientShape;
  start: Point;
  end: Point;
  stops: GradientStop[];
  reverse?: boolean;
  /** Adds a little noise so smooth gradients don't band. */
  dither?: boolean;
}

/** Draws a gradient across a width × height area (in its own coordinates). */
export function renderGradient(width: number, height: number, options: GradientOptions): Pixels {
  const size = 1024;
  const lut = gradientLut(options.reverse ? reverseStops(options.stops) : options.stops, size);
  const out = createPixels(width, height);
  const { data } = out;
  let o = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, o += 4) {
      const t = gradientPosition(options.shape, options.start, options.end, x + 0.5, y + 0.5);
      const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
      const i = Math.round(clamped * (size - 1)) * 4;
      // Ordered dither: a fixed pattern of ±0.5 levels.
      const d = options.dither ? ((((x & 3) * 4 + (y & 3)) * 7) % 16) / 16 - 0.47 : 0;
      data[o] = (lut[i] ?? 0) + d;
      data[o + 1] = (lut[i + 1] ?? 0) + d;
      data[o + 2] = (lut[i + 2] ?? 0) + d;
      data[o + 3] = lut[i + 3] ?? 0;
    }
  }
  return out;
}
