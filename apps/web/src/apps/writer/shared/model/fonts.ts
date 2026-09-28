import type { Theme } from './types';

/**
 * Fonts. Word documents name Microsoft's fonts, which most hosts don't
 * have, so each is followed by a bundled face with the same metrics
 * (Carlito for Calibri and so on) so lines break where Word breaks them.
 */

export type FontCategory = 'sans' | 'serif' | 'mono' | 'display' | 'script';

export interface FontInfo {
  name: string;
  category: FontCategory;
  /** A bundled or common face to use when the host lacks this one. */
  fallback?: string;
  /** Height of a single line as a multiple of the font size. */
  lineHeight?: number;
}

/** Metric-compatible faces bundled with Nimbus. */
export const BUNDLED_FONTS = ['Carlito', 'Caladea', 'Tinos', 'Arimo', 'Cousine'] as const;

/**
 * The fonts Writer lists, as in Word's font box. Line heights are each
 * font's ascent plus descent plus line gap, which is what Word's single
 * line spacing uses.
 */
export const FONTS: FontInfo[] = [
  { name: 'Arial', category: 'sans', fallback: 'Arimo', lineHeight: 1.149 },
  { name: 'Arial Black', category: 'sans', fallback: 'Arimo', lineHeight: 1.41 },
  { name: 'Arial Narrow', category: 'sans', fallback: 'Arimo', lineHeight: 1.149 },
  { name: 'Book Antiqua', category: 'serif', fallback: 'Tinos', lineHeight: 1.17 },
  { name: 'Bookman Old Style', category: 'serif', fallback: 'Tinos', lineHeight: 1.17 },
  { name: 'Calibri', category: 'sans', fallback: 'Carlito', lineHeight: 1.2207 },
  { name: 'Calibri Light', category: 'sans', fallback: 'Carlito', lineHeight: 1.2207 },
  { name: 'Cambria', category: 'serif', fallback: 'Caladea', lineHeight: 1.1719 },
  { name: 'Candara', category: 'sans', fallback: 'Carlito', lineHeight: 1.2207 },
  { name: 'Century Gothic', category: 'sans', fallback: 'Arimo', lineHeight: 1.2251 },
  { name: 'Comic Sans MS', category: 'script', fallback: 'Arimo', lineHeight: 1.3936 },
  { name: 'Consolas', category: 'mono', fallback: 'Cousine', lineHeight: 1.1719 },
  { name: 'Constantia', category: 'serif', fallback: 'Caladea', lineHeight: 1.2207 },
  { name: 'Corbel', category: 'sans', fallback: 'Carlito', lineHeight: 1.2207 },
  { name: 'Courier New', category: 'mono', fallback: 'Cousine', lineHeight: 1.1328 },
  { name: 'Franklin Gothic Book', category: 'sans', fallback: 'Arimo', lineHeight: 1.1318 },
  { name: 'Garamond', category: 'serif', fallback: 'Tinos', lineHeight: 1.1265 },
  { name: 'Georgia', category: 'serif', fallback: 'Tinos', lineHeight: 1.1362 },
  { name: 'Helvetica', category: 'sans', fallback: 'Arimo', lineHeight: 1.149 },
  { name: 'Impact', category: 'display', fallback: 'Arimo', lineHeight: 1.2197 },
  { name: 'Inter', category: 'sans', lineHeight: 1.21 },
  { name: 'JetBrains Mono', category: 'mono', lineHeight: 1.32 },
  { name: 'Lucida Console', category: 'mono', fallback: 'Cousine', lineHeight: 1.0 },
  { name: 'Palatino Linotype', category: 'serif', fallback: 'Tinos', lineHeight: 1.1362 },
  { name: 'Segoe UI', category: 'sans', fallback: 'Arimo', lineHeight: 1.33 },
  { name: 'Tahoma', category: 'sans', fallback: 'Arimo', lineHeight: 1.2065 },
  { name: 'Times New Roman', category: 'serif', fallback: 'Tinos', lineHeight: 1.149 },
  { name: 'Trebuchet MS', category: 'sans', fallback: 'Arimo', lineHeight: 1.1616 },
  { name: 'Verdana', category: 'sans', fallback: 'Arimo', lineHeight: 1.2153 },
  { name: 'Carlito', category: 'sans', lineHeight: 1.2207 },
  { name: 'Caladea', category: 'serif', lineHeight: 1.1719 },
  { name: 'Tinos', category: 'serif', lineHeight: 1.149 },
  { name: 'Arimo', category: 'sans', lineHeight: 1.149 },
  { name: 'Cousine', category: 'mono', lineHeight: 1.1328 },
];

/** The sizes in Word's font size box, which Grow and Shrink Font step through. */
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
export const MIN_SIZE = 1;
export const MAX_SIZE = 1638;

const BY_NAME = new Map(FONTS.map((font) => [font.name.toLowerCase(), font]));

export function fontInfo(name: string): FontInfo | undefined {
  return BY_NAME.get(name.toLowerCase());
}

const GENERIC: Record<FontCategory, string> = {
  sans: 'sans-serif',
  serif: 'serif',
  mono: 'monospace',
  display: 'sans-serif',
  script: 'cursive',
};

/** Guesses a family's kind from its name for fonts Writer doesn't know. */
function guessCategory(name: string): FontCategory {
  if (/mono|courier|code|consol/i.test(name)) return 'mono';
  if (/serif|roman|times|garamond|georgia|book|antiqua|palatino|cambria|minion/i.test(name))
    return /sans/i.test(name) ? 'sans' : 'serif';
  return 'sans';
}

const quote = (name: string) => `"${name.replace(/["\\]/g, '')}"`;

/** A CSS font-family list for a font name, with its bundled stand-in. */
export function fontStack(name: string): string {
  const info = fontInfo(name);
  const category = info?.category ?? guessCategory(name);
  const fallback =
    info?.fallback ??
    (category === 'serif' ? 'Tinos' : category === 'mono' ? 'Cousine' : 'Carlito');
  const families = [quote(name)];
  if (fallback.toLowerCase() !== name.toLowerCase()) families.push(quote(fallback));
  families.push(GENERIC[category]);
  return families.join(', ');
}

/** Resolves `+body` and `+heading` to the theme's fonts. */
export function resolveFont(name: string, theme: Theme): string {
  if (name === '+body') return theme.fonts.minor;
  if (name === '+heading') return theme.fonts.major;
  return name;
}

/** Word's single line height for a font, as a multiple of its size. */
export function singleLine(name: string): number {
  return fontInfo(name)?.lineHeight ?? 1.17;
}
