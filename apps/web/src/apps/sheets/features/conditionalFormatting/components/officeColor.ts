import {
  normalizeHex,
  parseThemeColor,
  THEME_SLOTS,
  type ThemeSlot,
} from '@/components/office/color';

import type { Color } from '../../../shared/model/styles';

/**
 * The Office colour pickers speak `#rrggbb` and theme names with a shade
 * (`accent1+40`); the model speaks `#RRGGBB` and theme indexes with a
 * tint. These convert between them, theme slots being in the same order
 * as `.xlsx` theme indexes.
 */

const SLOTS: readonly ThemeSlot[] = [...THEME_SLOTS, 'hyperlink', 'followedHyperlink'];

export function toOfficeColor(color: Color | undefined): string | undefined {
  if (color === undefined) return undefined;
  if (typeof color === 'string') return color.toLowerCase();
  const slot = SLOTS[color.theme] ?? 'text1';
  const shade = Math.round((color.tint ?? 0) * 100);
  return shade === 0 ? slot : `${slot}${shade > 0 ? '+' : ''}${String(shade)}`;
}

/** A picked colour as the model keeps it, or undefined for Automatic and No Color. */
export function fromOfficeColor(color: string): Color | undefined {
  const hex = normalizeHex(color);
  if (hex) return `#${hex.slice(1).toUpperCase()}`;
  const ref = parseThemeColor(color);
  if (!ref) return undefined;
  const theme = SLOTS.indexOf(ref.slot);
  return ref.shade ? { theme, tint: ref.shade / 100 } : { theme };
}
