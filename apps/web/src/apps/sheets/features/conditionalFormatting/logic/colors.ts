import { OFFICE_THEME, type ThemeColors } from '@/components/office/theme';

import type { Color } from '../../../shared/model/styles';

/**
 * Colours as conditional formatting works with them: data bars and colour
 * scales need real red, green and blue to draw and blend, so theme colours
 * are looked up and tinted as Excel tints them, in HSL.
 */

/** `.xlsx`'s theme colour numbers, in order. */
const THEME_ORDER: readonly (keyof ThemeColors)[] = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
];

type Rgb = [number, number, number];

export function parseRgb(hex: string): Rgb {
  const digits = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '000000';
  const n = parseInt(digits, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function formatRgb([r, g, b]: Rgb): string {
  const part = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

function toHsl([r, g, b]: Rgb): Rgb {
  const [rf, gf, bf] = [r / 255, g / 255, b / 255];
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === rf
      ? (gf - bf) / d + (gf < bf ? 6 : 0)
      : max === gf
        ? (bf - rf) / d + 2
        : (rf - gf) / d + 4;
  return [h / 6, s, l];
}

function fromHsl([h, s, l]: Rgb): Rgb {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

/** A colour lightened (tint > 0) or darkened (tint < 0) as `.xlsx` tints do. */
export function applyTint(hex: string, tint: number): string {
  if (!tint) return formatRgb(parseRgb(hex));
  const [h, s, l] = toHsl(parseRgb(hex));
  const lum = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  return formatRgb(fromHsl([h, s, lum]));
}

/** A model colour as `#RRGGBB`, theme colours from `theme` (the Office theme's by default). */
export function resolveColor(color: Color, theme: ThemeColors = OFFICE_THEME.colors): string {
  if (typeof color === 'string') return formatRgb(parseRgb(color));
  const name = THEME_ORDER[color.theme];
  return applyTint(name ? theme[name] : '#000000', color.tint ?? 0);
}

/** The colour `t` of the way (0 to 1) from `a` to `b`, blended as colour scales blend. */
export function blend(a: string, b: string, t: number): string {
  const x = parseRgb(a);
  const y = parseRgb(b);
  return formatRgb([0, 1, 2].map((i) => (x[i] ?? 0) + ((y[i] ?? 0) - (x[i] ?? 0)) * t) as Rgb);
}
