import { LEGACY_PALETTE } from '../../../shared/format/palette';
import type { Color } from '../../../shared/model/styles';
import { attr, boolAttr, kidAt, kids, numAttr } from '../../../shared/ooxml/xml';

/**
 * A colour element (`<color>`, `<fgColor>`, `<tabColor>`) as the model
 * keeps it: `rgb` (ARGB, alpha ignored) as `#RRGGBB`, `theme` with its
 * `tint` as they are, and `indexed` through the workbook's palette.
 * Null is Automatic (`auto="1"`, or the system colours 64 and 65);
 * undefined is no colour at all.
 */
export type ReadColor = (node: Element | undefined) => Color | null | undefined;

/** Excel's indexed colours: the 8 basic ones, then the 56 of the legacy palette. */
const DEFAULT_INDEXED = [...LEGACY_PALETTE.slice(0, 8), ...LEGACY_PALETTE];

function hex(value: string | null): string | undefined {
  if (!value) return undefined;
  const digits = value.replace(/^#/, '');
  if (!/^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(digits)) return undefined;
  return `#${digits.slice(-6).toUpperCase()}`;
}

/** The palette a styles part gives `<colors><indexedColors>`, or Excel's. */
export function indexedPalette(styleSheet: Element | undefined): string[] {
  const custom = kids(kidAt(styleSheet, 'colors', 'indexedColors'), 'rgbColor');
  if (!custom.length) return DEFAULT_INDEXED;
  return DEFAULT_INDEXED.map((fallback, i) => hex(attr(custom[i], 'rgb')) ?? fallback);
}

export function colorReader(palette: string[]): ReadColor {
  return (node) => {
    if (!node) return undefined;
    if (boolAttr(node, 'auto', false)) return null;
    const theme = numAttr(node, 'theme');
    if (theme !== undefined && theme >= 0) {
      const tint = numAttr(node, 'tint');
      return tint ? { theme, tint } : { theme };
    }
    const rgb = hex(attr(node, 'rgb'));
    if (rgb) return rgb;
    const indexed = numAttr(node, 'indexed');
    if (indexed === undefined) return undefined;
    return palette[indexed] ?? null;
  };
}

/** Whether two colours read from a file are the same. */
export function sameColor(a: Color | null | undefined, b: Color | null | undefined): boolean {
  if (!a || !b || typeof a === 'string' || typeof b === 'string') return a === b;
  return a.theme === b.theme && (a.tint ?? 0) === (b.tint ?? 0);
}
