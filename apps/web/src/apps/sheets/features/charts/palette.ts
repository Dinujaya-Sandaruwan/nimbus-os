import { resolveColor, type ColorTheme } from '@/components/office/color';

import type { ChartColorScheme } from '../../shared/model/charts';

/**
 * The colours charts draw with, as Office 2013 and later pick them: the
 * theme's six accents in turn, then the same six darker, lighter and so on
 * (the chart colour style's "variations"); text, axes and gridlines in
 * tints of the theme's text colour. Colours are Office colour strings.
 */

/**
 * The variations Office's colour styles cycle through once the six
 * accents are used, as shade percentages: lumMod 60%, lumMod 80% lumOff 20%...
 */
export const COLOR_VARIATIONS = [0, -40, 20, -20, 40, -50, 30, -30, 50] as const;

/** Chart text: Text 1 at 65% (#595959). */
export const CHART_TEXT = 'text1+35';
/** Data labels: Text 1 at 75% (#404040). */
export const LABEL_TEXT = 'text1+25';
/** Gridlines and the chart area's border: Text 1 at 15% (#d9d9d9). */
export const GRIDLINE = 'text1+85';
/** The category axis line: Text 1 at 25% (#bfbfbf). */
export const AXIS_LINE = 'text1+75';
export const CHART_BACKGROUND = 'background1';

interface SchemeInfo {
  id: ChartColorScheme;
  label: string;
  /** Colorful schemes cycle these accents; monochromatic ones shade one colour. */
  colors: readonly string[];
  monochrome?: boolean;
  /** Monochromatic schemes run light to dark rather than dark to light. */
  reverse?: boolean;
}

const accents = (...numbers: number[]) => numbers.map((n) => `accent${String(n)}`);

const COLORFUL_1: SchemeInfo = {
  id: 'colorful1',
  label: 'Colorful Palette 1',
  colors: accents(1, 2, 3, 4, 5, 6),
};

/** Chart Design > Change Colors, in the gallery's order. */
export const COLOR_SCHEMES: readonly SchemeInfo[] = [
  COLORFUL_1,
  { id: 'colorful2', label: 'Colorful Palette 2', colors: accents(2, 4, 6) },
  { id: 'colorful3', label: 'Colorful Palette 3', colors: accents(3, 5) },
  { id: 'colorful4', label: 'Colorful Palette 4', colors: accents(6, 5, 4) },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    id: `monochromatic${String(n)}` as ChartColorScheme,
    label: `Monochromatic Palette ${String(n)}`,
    colors: accents(n),
    monochrome: true,
  })),
  { id: 'monochromatic7', label: 'Monochromatic Palette 7', colors: ['text1'], monochrome: true },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    id: `monochromatic${String(n + 7)}` as ChartColorScheme,
    label: `Monochromatic Palette ${String(n + 7)}`,
    colors: accents(n),
    monochrome: true,
    reverse: true,
  })),
];

export function colorScheme(id: ChartColorScheme): SchemeInfo {
  return COLOR_SCHEMES.find((scheme) => scheme.id === id) ?? COLORFUL_1;
}

/** A shade written into an Office colour string: `accent1-40`. */
export function shaded(color: string, shade: number): string {
  const rounded = Math.round(shade);
  if (rounded === 0) return color;
  return `${color}${rounded > 0 ? '+' : ''}${String(rounded)}`;
}

/**
 * The colour of series (or, with Vary Colors, point) `index` of `count`,
 * as the scheme deals them out.
 */
export function seriesColor(scheme: ChartColorScheme, index: number, count = 1): string {
  const info = colorScheme(scheme);
  if (info.monochrome) {
    const base = info.colors[0] ?? 'accent1';
    // Spread dark to light (or light to dark) across the series.
    const span = count <= 1 ? 0.5 : index / (count - 1);
    const along = info.reverse ? 1 - span : span;
    // Text 1 is black, so its greys come from lightening alone.
    if (base === 'text1') return shaded(base, 15 + Math.round(along * 70));
    return shaded(base, Math.round(along * 100 - 50));
  }
  const colors = info.colors;
  const accent = colors[index % colors.length] ?? 'accent1';
  const variation =
    COLOR_VARIATIONS[Math.floor(index / colors.length) % COLOR_VARIATIONS.length] ?? 0;
  return shaded(accent, variation);
}

/** A chart colour as `#rrggbb`; black for anything unreadable. */
export function chartHex(color: string, theme: ColorTheme): string {
  return resolveColor(color, theme) ?? '#000000';
}
