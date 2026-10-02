import {
  normalizeHex,
  parseThemeColor,
  themeColor,
  type ThemeSlot,
} from '@/components/office/color';

import type { Color } from '../model/styles';

/**
 * Between the Office kit's colours (`#rrggbb`, `accent1+40`, `auto`) and
 * a workbook's (`#RRGGBB`, or a theme index with a tint), so the shared
 * colour palette can colour cells and tabs.
 */

/** Theme slots by their `.xlsx` index: light 1, dark 1, light 2, dark 2, the accents, the links. */
const SLOTS: readonly ThemeSlot[] = [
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
  'hyperlink',
  'followedHyperlink',
];

/** A palette colour as a workbook keeps it; null for `auto` and anything unreadable. */
export function fromOfficeColor(color: string): Color | null {
  const hex = normalizeHex(color);
  if (hex) return hex.toUpperCase();
  const ref = parseThemeColor(color);
  if (!ref) return null;
  const theme = SLOTS.indexOf(ref.slot);
  return ref.shade ? { theme, tint: ref.shade / 100 } : { theme };
}

/** A workbook's colour as the palette names it, to outline the one in use. */
export function toOfficeColor(color: Color | null | undefined): string | undefined {
  if (color === null || color === undefined) return undefined;
  if (typeof color === 'string') return normalizeHex(color) ?? undefined;
  const slot = SLOTS[color.theme];
  return slot && themeColor(slot, Math.round((color.tint ?? 0) * 100));
}
