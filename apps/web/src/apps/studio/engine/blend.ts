/**
 * Blend modes, following the W3C Compositing spec where it has them and
 * Photoshop's formulas for the rest, and the source-over compositing
 * that uses them.
 */
import type { Mask } from './mask';
import type { Pixels, Rect } from './pixels';

export type BlendMode =
  | 'normal'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

/** Menu order, in Photoshop's groups. */
export const BLEND_MODE_GROUPS: { mode: BlendMode; label: string }[][] = [
  [
    { mode: 'normal', label: 'Normal' },
    { mode: 'dissolve', label: 'Dissolve' },
  ],
  [
    { mode: 'darken', label: 'Darken' },
    { mode: 'multiply', label: 'Multiply' },
    { mode: 'color-burn', label: 'Color Burn' },
    { mode: 'linear-burn', label: 'Linear Burn' },
    { mode: 'darker-color', label: 'Darker Color' },
  ],
  [
    { mode: 'lighten', label: 'Lighten' },
    { mode: 'screen', label: 'Screen' },
    { mode: 'color-dodge', label: 'Color Dodge' },
    { mode: 'linear-dodge', label: 'Linear Dodge (Add)' },
    { mode: 'lighter-color', label: 'Lighter Color' },
  ],
  [
    { mode: 'overlay', label: 'Overlay' },
    { mode: 'soft-light', label: 'Soft Light' },
    { mode: 'hard-light', label: 'Hard Light' },
    { mode: 'vivid-light', label: 'Vivid Light' },
    { mode: 'linear-light', label: 'Linear Light' },
    { mode: 'pin-light', label: 'Pin Light' },
    { mode: 'hard-mix', label: 'Hard Mix' },
  ],
  [
    { mode: 'difference', label: 'Difference' },
    { mode: 'exclusion', label: 'Exclusion' },
    { mode: 'subtract', label: 'Subtract' },
    { mode: 'divide', label: 'Divide' },
  ],
  [
    { mode: 'hue', label: 'Hue' },
    { mode: 'saturation', label: 'Saturation' },
    { mode: 'color', label: 'Color' },
    { mode: 'luminosity', label: 'Luminosity' },
  ],
];

export const BLEND_MODES: BlendMode[] = BLEND_MODE_GROUPS.flat().map((m) => m.mode);

export const BLEND_MODE_LABELS = Object.fromEntries(
  BLEND_MODE_GROUPS.flat().map((m) => [m.mode, m.label]),
) as Record<BlendMode, string>;

/** Channel blends, on values from 0 to 1: backdrop b, source s. */
type Separable = (b: number, s: number) => number;

const colorDodge: Separable = (b, s) => (b === 0 ? 0 : s >= 1 ? 1 : Math.min(1, b / (1 - s)));
const colorBurn: Separable = (b, s) => (b >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s));
const hardLight: Separable = (b, s) => (s <= 0.5 ? b * 2 * s : b + (2 * s - 1) - b * (2 * s - 1));
const vividLight: Separable = (b, s) => (s <= 0.5 ? colorBurn(b, 2 * s) : colorDodge(b, 2 * s - 1));

const SEPARABLE: Partial<Record<BlendMode, Separable>> = {
  normal: (_b, s) => s,
  dissolve: (_b, s) => s,
  darken: Math.min,
  multiply: (b, s) => b * s,
  'color-burn': colorBurn,
  'linear-burn': (b, s) => Math.max(0, b + s - 1),
  lighten: Math.max,
  screen: (b, s) => b + s - b * s,
  'color-dodge': colorDodge,
  'linear-dodge': (b, s) => Math.min(1, b + s),
  overlay: (b, s) => hardLight(s, b),
  'soft-light': (b, s) => {
    if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
    const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
    return b + (2 * s - 1) * (d - b);
  },
  'hard-light': hardLight,
  'vivid-light': vividLight,
  'linear-light': (b, s) => Math.min(1, Math.max(0, b + 2 * s - 1)),
  'pin-light': (b, s) => (s <= 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 1)),
  'hard-mix': (b, s) => (b + s >= 1 ? 1 : 0),
  difference: (b, s) => Math.abs(b - s),
  exclusion: (b, s) => b + s - 2 * b * s,
  subtract: (b, s) => Math.max(0, b - s),
  divide: (b, s) => (s <= 0 ? (b <= 0 ? 0 : 1) : Math.min(1, b / s)),
};

// Non-separable helpers (W3C): lightness, clipping and saturation of RGB.
function lum(r: number, g: number, b: number): number {
  return 0.3 * r + 0.59 * g + 0.11 * b;
}

function clipColor(out: Float64Array): void {
  const r = out[0] ?? 0;
  const g = out[1] ?? 0;
  const b = out[2] ?? 0;
  const l = lum(r, g, b);
  const n = Math.min(r, g, b);
  const x = Math.max(r, g, b);
  for (let c = 0; c < 3; c++) {
    let v = out[c] ?? 0;
    if (n < 0) v = l + ((v - l) * l) / (l - n || 1);
    if (x > 1) v = l + ((v - l) * (1 - l)) / (x - l || 1);
    out[c] = v;
  }
}

function setLum(r: number, g: number, b: number, l: number, out: Float64Array): void {
  const d = l - lum(r, g, b);
  out[0] = r + d;
  out[1] = g + d;
  out[2] = b + d;
  clipColor(out);
}

function sat(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function setSat(r: number, g: number, b: number, s: number, out: Float64Array): void {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const range = max - min;
  const scale = (v: number): number => (range > 0 ? ((v - min) * s) / range : 0);
  out[0] = scale(r);
  out[1] = scale(g);
  out[2] = scale(b);
}

/** Writes B(backdrop, source) for a non-separable mode into `out`. */
function nonSeparable(
  mode: BlendMode,
  br: number,
  bg: number,
  bb: number,
  sr: number,
  sg: number,
  sb: number,
  out: Float64Array,
): void {
  switch (mode) {
    case 'hue':
      setSat(sr, sg, sb, sat(br, bg, bb), out);
      setLum(out[0] ?? 0, out[1] ?? 0, out[2] ?? 0, lum(br, bg, bb), out);
      return;
    case 'saturation':
      setSat(br, bg, bb, sat(sr, sg, sb), out);
      setLum(out[0] ?? 0, out[1] ?? 0, out[2] ?? 0, lum(br, bg, bb), out);
      return;
    case 'color':
      setLum(sr, sg, sb, lum(br, bg, bb), out);
      return;
    case 'luminosity':
      setLum(br, bg, bb, lum(sr, sg, sb), out);
      return;
    case 'darker-color':
      if (lum(sr, sg, sb) < lum(br, bg, bb)) out.set([sr, sg, sb]);
      else out.set([br, bg, bb]);
      return;
    default:
      // 'lighter-color'
      if (lum(sr, sg, sb) > lum(br, bg, bb)) out.set([sr, sg, sb]);
      else out.set([br, bg, bb]);
  }
}

/** A hash of a position to [0, 1), stable between renders, for Dissolve. */
function dither(x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export interface BlendOptions {
  mode: BlendMode;
  /** 0–1. */
  opacity: number;
  /** Where the source's top-left lands in the backdrop. */
  x?: number;
  y?: number;
  /** Only this part of the backdrop is touched. */
  rect?: Rect;
  /** Scales the source's coverage; positioned in backdrop coordinates. */
  mask?: { mask: Mask; x: number; y: number; outside: number } | null;
  /** Keep the backdrop's transparency (clipping masks, locked transparency). */
  preserveAlpha?: boolean;
}

/**
 * Plain source-over, the case every layer and most strokes are: the same
 * sum as blendInto below without the steps that need a blend function.
 */
function blendNormal(
  backdrop: Pixels,
  source: Pixels,
  opacity: number,
  ox: number,
  oy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  mask: BlendOptions['mask'],
): void {
  const bd = backdrop.data;
  const sd = source.data;
  const bw = backdrop.width;
  const sw = source.width;
  const inv = 1 / 255;
  const m = mask?.mask;
  const mw = m?.width ?? 0;
  const mh = m?.height ?? 0;
  const md = m?.data;
  const mx0 = mask?.x ?? 0;
  const my0 = mask?.y ?? 0;
  const outside = mask?.outside ?? 255;
  const k = opacity * inv;
  for (let y = y0; y < y1; y++) {
    const my = y - my0;
    const inRow = my >= 0 && my < mh;
    let si = ((y - oy) * sw + (x0 - ox)) * 4;
    let bi = (y * bw + x0) * 4;
    for (let x = x0; x < x1; x++, si += 4, bi += 4) {
      const sa = sd[si + 3] ?? 0;
      if (sa === 0) continue;
      let as = sa * k;
      if (md) {
        const mx = x - mx0;
        const value = inRow && mx >= 0 && mx < mw ? (md[my * mw + mx] ?? 0) : outside;
        if (value === 0) continue;
        as *= value * inv;
      }
      const ba = bd[bi + 3] ?? 0;
      if (as >= 1 || ba === 0) {
        bd[bi] = sd[si] ?? 0;
        bd[bi + 1] = sd[si + 1] ?? 0;
        bd[bi + 2] = sd[si + 2] ?? 0;
        bd[bi + 3] = as >= 1 ? 255 : as * 255;
        continue;
      }
      if (ba === 255) {
        const rest = 1 - as;
        bd[bi] = (sd[si] ?? 0) * as + (bd[bi] ?? 0) * rest;
        bd[bi + 1] = (sd[si + 1] ?? 0) * as + (bd[bi + 1] ?? 0) * rest;
        bd[bi + 2] = (sd[si + 2] ?? 0) * as + (bd[bi + 2] ?? 0) * rest;
        continue;
      }
      const keep = ba * inv * (1 - as);
      const ao = as + keep;
      const norm = 1 / ao;
      bd[bi] = ((sd[si] ?? 0) * as + (bd[bi] ?? 0) * keep) * norm;
      bd[bi + 1] = ((sd[si + 1] ?? 0) * as + (bd[bi + 1] ?? 0) * keep) * norm;
      bd[bi + 2] = ((sd[si + 2] ?? 0) * as + (bd[bi + 2] ?? 0) * keep) * norm;
      bd[bi + 3] = ao * 255;
    }
  }
}

/**
 * Blends `source` over `backdrop`, in place. Both are straight (not
 * premultiplied) RGBA; the backdrop may be transparent.
 */
export function blendInto(backdrop: Pixels, source: Pixels, options: BlendOptions): void {
  const { mode, opacity } = options;
  const ox = Math.round(options.x ?? 0);
  const oy = Math.round(options.y ?? 0);
  const limit = options.rect ?? { x: 0, y: 0, width: backdrop.width, height: backdrop.height };
  const x0 = Math.max(0, limit.x, ox);
  const y0 = Math.max(0, limit.y, oy);
  const x1 = Math.min(backdrop.width, limit.x + limit.width, ox + source.width);
  const y1 = Math.min(backdrop.height, limit.y + limit.height, oy + source.height);
  if (x1 <= x0 || y1 <= y0 || opacity <= 0) return;
  if (mode === 'normal' && !options.preserveAlpha) {
    blendNormal(backdrop, source, opacity, ox, oy, x0, y0, x1, y1, options.mask);
    return;
  }
  const separable = SEPARABLE[mode];
  const mask = options.mask;
  const preserve = options.preserveAlpha === true;
  const bd = backdrop.data;
  const sd = source.data;
  const blended = new Float64Array(3);
  const inv = 1 / 255;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const si = ((y - oy) * source.width + (x - ox)) * 4;
      let as = (sd[si + 3] ?? 0) * inv * opacity;
      if (as <= 0) continue;
      if (mask) {
        const mx = x - mask.x;
        const my = y - mask.y;
        const inside = mx >= 0 && my >= 0 && mx < mask.mask.width && my < mask.mask.height;
        as *= (inside ? (mask.mask.data[my * mask.mask.width + mx] ?? 0) : mask.outside) * inv;
        if (as <= 0) continue;
      }
      if (mode === 'dissolve') {
        if (dither(x, y) >= as) continue;
        as = 1;
      }
      const bi = (y * backdrop.width + x) * 4;
      const ab = (bd[bi + 3] ?? 0) * inv;
      if (preserve && ab <= 0) continue;
      const sr = (sd[si] ?? 0) * inv;
      const sg = (sd[si + 1] ?? 0) * inv;
      const sb = (sd[si + 2] ?? 0) * inv;
      const br = (bd[bi] ?? 0) * inv;
      const bg = (bd[bi + 1] ?? 0) * inv;
      const bb = (bd[bi + 2] ?? 0) * inv;
      if (separable) {
        blended[0] = separable(br, sr);
        blended[1] = separable(bg, sg);
        blended[2] = separable(bb, sb);
      } else {
        nonSeparable(mode, br, bg, bb, sr, sg, sb, blended);
      }
      // Where the backdrop is transparent the source shows as it is.
      const r = (1 - ab) * sr + ab * (blended[0] ?? 0);
      const g = (1 - ab) * sg + ab * (blended[1] ?? 0);
      const b = (1 - ab) * sb + ab * (blended[2] ?? 0);
      if (preserve) {
        bd[bi] = (br + (r - br) * as) * 255;
        bd[bi + 1] = (bg + (g - bg) * as) * 255;
        bd[bi + 2] = (bb + (b - bb) * as) * 255;
        continue;
      }
      const ao = as + ab * (1 - as);
      const keep = ab * (1 - as);
      bd[bi] = ((as * r + keep * br) / ao) * 255;
      bd[bi + 1] = ((as * g + keep * bg) / ao) * 255;
      bd[bi + 2] = ((as * b + keep * bb) / ao) * 255;
      bd[bi + 3] = ao * 255;
    }
  }
}

/**
 * Mixes `changed` into `backdrop` by `amount` (0–1) and a mask, as an
 * adjustment layer does with its result. Both are the same size.
 */
export function mixInto(
  backdrop: Pixels,
  changed: Pixels,
  amount: number,
  rect: Rect,
  mask?: BlendOptions['mask'],
): void {
  const bd = backdrop.data;
  const cd = changed.data;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      let k = amount;
      if (mask) {
        const mx = x - mask.x;
        const my = y - mask.y;
        const inside = mx >= 0 && my >= 0 && mx < mask.mask.width && my < mask.mask.height;
        k *= (inside ? (mask.mask.data[my * mask.mask.width + mx] ?? 0) : mask.outside) / 255;
      }
      if (k <= 0) continue;
      const i = (y * backdrop.width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = bd[i + c] ?? 0;
        bd[i + c] = v + ((cd[i + c] ?? 0) - v) * k;
      }
    }
  }
}
