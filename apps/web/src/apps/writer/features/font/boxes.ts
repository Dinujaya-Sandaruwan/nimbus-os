import { FONTS } from '../../shared/model/fonts';
import type { Theme } from '../../shared/model/types';

import { MAX_SIZE, MIN_SIZE } from './commands';

/**
 * What Word's font and size boxes show, and what they make of what's
 * typed into them.
 */

const THEME_HINTS = { '+heading': '(Headings)', '+body': '(Body)' } as const;

/** Every font the list offers, by name. */
export const FONT_NAMES = FONTS.map((font) => font.name).sort((a, b) => a.localeCompare(b));

/** "Calibri (Body)" for the theme's body font, a font's own name otherwise. */
export function fontLabel(font: string | undefined, theme: Theme): string {
  if (font === '+body') return `${theme.fonts.minor} ${THEME_HINTS['+body']}`;
  if (font === '+heading') return `${theme.fonts.major} ${THEME_HINTS['+heading']}`;
  return font ?? '';
}

/**
 * The font to set for text typed in the box: a theme font by its label, a
 * listed font in its own capitals, anything else as typed (Word keeps
 * fonts the machine lacks and draws them in a stand-in).
 */
export function parseFont(text: string, theme: Theme): string | null {
  const name = text.trim();
  if (!name) return null;
  const lower = name.toLowerCase();
  for (const [font, hint] of Object.entries(THEME_HINTS)) {
    if (lower === fontLabel(font, theme).toLowerCase() || lower === hint.toLowerCase()) return font;
  }
  return FONT_NAMES.find((candidate) => candidate.toLowerCase() === lower) ?? name;
}

/** The first font whose name starts with what's typed, to complete it in the box. */
export function completeFont(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (!lower) return undefined;
  const match = FONT_NAMES.find((name) => name.toLowerCase().startsWith(lower));
  return match && text + match.slice(text.length);
}

/** Size in points as the box shows it: "11", "10.5". */
export function sizeLabel(size: number | undefined): string {
  return size === undefined ? '' : String(size);
}

/** A typed size, to the half point Word keeps; null when it isn't one. */
export function parseSize(text: string): number | null {
  const value = Number(text.trim());
  if (!text.trim() || !Number.isFinite(value)) return null;
  const size = Math.round(value * 2) / 2;
  return size >= MIN_SIZE && size <= MAX_SIZE ? size : null;
}
