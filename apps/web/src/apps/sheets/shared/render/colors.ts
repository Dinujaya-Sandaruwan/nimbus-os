import type { Color } from '../model/styles';

/**
 * The Office theme's twelve colours in `.xlsx` order (light 1, dark 1,
 * light 2, dark 2, six accents, hyperlink, followed hyperlink), which theme
 * colours index. Workbooks that bring their own theme can replace them.
 */
export const OFFICE_THEME: readonly string[] = [
  '#FFFFFF',
  '#000000',
  '#E7E6E6',
  '#44546A',
  '#4472C4',
  '#ED7D31',
  '#A5A5A5',
  '#FFC000',
  '#5B9BD5',
  '#70AD47',
  '#0563C1',
  '#954F72',
];

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const hex2 = (n: number) => clamp(n).toString(16).padStart(2, '0').toUpperCase();

/**
 * A colour lightened (tint above 0) or darkened (below) as Excel tints
 * theme colours. Excel tints in HSL lightness; scaling each channel toward
 * white or black matches it to within a shade for the palette's tints.
 */
export function tinted(hex: string, tint: number): string {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!value || !tint) return hex.startsWith('#') ? hex : `#${hex}`;
  const channels = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
  const mixed = channels.map((c) => (tint < 0 ? c * (1 + tint) : c + (255 - c) * tint));
  return `#${mixed.map(hex2).join('')}`;
}

/** The CSS colour for a style's colour, or `fallback` when it has none. */
export function cssColor(color: Color | null | undefined, fallback?: string): string | undefined {
  if (color === null || color === undefined) return fallback;
  if (typeof color === 'string') return color.startsWith('#') ? color : `#${color}`;
  const base = OFFICE_THEME[color.theme];
  return base ? tinted(base, color.tint ?? 0) : fallback;
}

/** Whether a background is dark enough that Automatic text on it shows white. */
export function isDark(css: string): boolean {
  const value = /^#([0-9a-f]{6})$/i.exec(css)?.[1];
  if (!value) return false;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
  return 0.299 * (r ?? 0) + 0.587 * (g ?? 0) + 0.114 * (b ?? 0) < 96;
}
