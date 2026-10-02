import type { OfficeTheme, ThemeColors } from './theme';

/**
 * Colours as the Office apps store them: `auto`, `#rrggbb`, or a theme colour
 * name with an optional lighter (`+`) or darker (`-`) percentage, the way
 * the colour palette offers "Blue, Accent 1, Lighter 40%".
 */

/** What colours resolve against: any theme, the Office apps' own or a file's. */
export type ColorTheme = Pick<OfficeTheme, 'colors'>;

/** Theme colour names in the order the colour palette shows them. */
export const THEME_SLOTS = [
  'background1',
  'text1',
  'background2',
  'text2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
] as const;

export type ThemeSlot = (typeof THEME_SLOTS)[number] | 'hyperlink' | 'followedHyperlink';

const SLOT_KEYS: Record<ThemeSlot, keyof ThemeColors> = {
  background1: 'lt1',
  text1: 'dk1',
  background2: 'lt2',
  text2: 'dk2',
  accent1: 'accent1',
  accent2: 'accent2',
  accent3: 'accent3',
  accent4: 'accent4',
  accent5: 'accent5',
  accent6: 'accent6',
  hyperlink: 'hlink',
  followedHyperlink: 'folHlink',
};

export interface ThemeColorRef {
  slot: ThemeSlot;
  /** Positive is lighter, negative darker, in percent. */
  shade: number;
}

export function parseThemeColor(color: string): ThemeColorRef | null {
  const match = /^([a-zA-Z]+\d?)([+-]\d+)?$/.exec(color);
  if (!match?.[1] || !(match[1] in SLOT_KEYS)) return null;
  return { slot: match[1] as ThemeSlot, shade: Number(match[2] ?? 0) };
}

export function themeColor(slot: ThemeSlot, shade = 0): string {
  return shade === 0 ? slot : `${slot}${shade > 0 ? '+' : ''}${shade}`;
}

export function normalizeHex(color: string): string | null {
  const match = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(color.trim());
  if (!match?.[1]) return null;
  const hex = match[1].length === 3 ? Array.from(match[1], (c) => c + c).join('') : match[1];
  return `#${hex.toLowerCase()}`;
}

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  const part = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === rn
      ? (gn - bn) / d + (gn < bn ? 6 : 0)
      : max === gn
        ? (bn - rn) / d + 2
        : (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0: number) => {
    const t = t0 < 0 ? t0 + 1 : t0 > 1 ? t0 - 1 : t0;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

/**
 * Lightens or darkens as Office does, on HSL luminance: "Lighter 40%" is
 * lumMod 60% plus lumOff 40%, "Darker 25%" is lumMod 75%.
 */
export function shadeHex(hex: string, shade: number): string {
  if (shade === 0) return hex;
  const [h, s, l] = rgbToHsl(toRgb(hex));
  const lum = shade > 0 ? l * (1 - shade / 100) + shade / 100 : l * (1 + shade / 100);
  return toHex(hslToRgb([h, s, lum]));
}

/**
 * Resolves a stored colour to `#rrggbb`, or null for `auto` (which means
 * the text colour that contrasts with the page) and anything unreadable.
 */
export function resolveColor(color: string | undefined, theme: ColorTheme): string | null {
  if (!color || color === 'auto') return null;
  const hex = normalizeHex(color);
  if (hex) return hex;
  const ref = parseThemeColor(color);
  if (!ref) return null;
  const base = normalizeHex(theme.colors[SLOT_KEYS[ref.slot]]) ?? '#000000';
  return shadeHex(base, ref.shade);
}

/** The lighter and darker variants each theme colour offers in the palette. */
export function paletteShades(slot: ThemeSlot, theme: ColorTheme): number[] {
  const base = resolveColor(slot, theme) ?? '#000000';
  const [, , l] = rgbToHsl(toRgb(base));
  if (l >= 0.99) return [-5, -15, -25, -35, -50];
  if (l <= 0.01) return [50, 35, 25, 15, 5];
  if (l < 0.2) return [90, 75, 50, 25, 10];
  if (l > 0.8) return [-10, -25, -50, -75, -90];
  return [80, 60, 40, -25, -50];
}

/** Black or white, whichever reads better on the background. */
export function contrastText(background: string): '#000000' | '#ffffff' {
  const hex = normalizeHex(background) ?? '#ffffff';
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.36 ? '#000000' : '#ffffff';
}

/** The text highlighter's fifteen colours, by the names Word's `w:highlight` uses. */
export const HIGHLIGHTS: Record<string, string> = {
  yellow: '#ffff00',
  green: '#00ff00',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  blue: '#0000ff',
  red: '#ff0000',
  darkBlue: '#000080',
  darkCyan: '#008080',
  darkGreen: '#008000',
  darkMagenta: '#800080',
  darkRed: '#800000',
  darkYellow: '#808000',
  darkGray: '#808080',
  lightGray: '#c0c0c0',
  black: '#000000',
};

/** The row of Standard Colors under the theme colours in the palette. */
export const STANDARD_COLORS: readonly [hex: string, name: string][] = [
  ['#c00000', 'Dark Red'],
  ['#ff0000', 'Red'],
  ['#ffc000', 'Orange'],
  ['#ffff00', 'Yellow'],
  ['#92d050', 'Light Green'],
  ['#00b050', 'Green'],
  ['#00b0f0', 'Light Blue'],
  ['#0070c0', 'Blue'],
  ['#002060', 'Dark Blue'],
  ['#7030a0', 'Purple'],
];

const SLOT_NAMES: Record<ThemeSlot, string> = {
  background1: 'Background 1',
  text1: 'Text 1',
  background2: 'Background 2',
  text2: 'Text 2',
  accent1: 'Accent 1',
  accent2: 'Accent 2',
  accent3: 'Accent 3',
  accent4: 'Accent 4',
  accent5: 'Accent 5',
  accent6: 'Accent 6',
  hyperlink: 'Hyperlink',
  followedHyperlink: 'Followed Hyperlink',
};

const HIGHLIGHT_NAMES: Record<string, string> = {
  darkBlue: 'Dark Blue',
  darkCyan: 'Teal',
  darkGreen: 'Green',
  darkMagenta: 'Violet',
  darkRed: 'Dark Red',
  darkYellow: 'Dark Yellow',
  darkGray: 'Gray 50%',
  lightGray: 'Gray 25%',
  green: 'Bright Green',
  cyan: 'Turquoise',
  magenta: 'Pink',
};

/** A highlighter colour's name as the Text Highlight Color menu gives it. */
export function highlightLabel(name: string): string {
  return HIGHLIGHT_NAMES[name] ?? name.charAt(0).toUpperCase() + name.slice(1);
}

/** A colour's name as the palette's ScreenTips give it: "Accent 1, Lighter 40%". */
export function colorLabel(color: string): string {
  if (color === 'auto') return 'Automatic';
  const hex = normalizeHex(color);
  if (hex) {
    const standard = STANDARD_COLORS.find(([value]) => value === hex);
    return standard ? standard[1] : `RGB(${toRgb(hex).join(', ')})`;
  }
  const ref = parseThemeColor(color);
  if (!ref) return color;
  const name = SLOT_NAMES[ref.slot];
  if (ref.shade === 0) return name;
  return `${name}, ${ref.shade > 0 ? 'Lighter' : 'Darker'} ${Math.abs(ref.shade)}%`;
}
