import { shadeHex, type ColorTheme } from '@/components/office/color';
import type { ThemeColors } from '@/components/office/theme';

import type { RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle, type CellStyle, type Color, type StyleTable } from '../../shared/model/styles';

/**
 * The colours Sort On Cell Color and Font Color go by. Two colours are the
 * same when they look the same, so a theme colour matches the hex it
 * resolves to.
 */

/** Theme colour indices as `.xlsx` numbers them: light 1, dark 1, light 2, dark 2, accents, links. */
const THEME_INDEX: readonly (keyof ThemeColors)[] = [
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

/** A colour as `#RRGGBB`, theme colours resolved and tinted. */
export function colorHex(color: Color, theme: ColorTheme): string {
  if (typeof color === 'string') return color.toUpperCase();
  const base = theme.colors[THEME_INDEX[color.theme] ?? 'dk1'];
  return (color.tint ? shadeHex(base, color.tint * 100) : base).toUpperCase();
}

/** Whether two colours look the same; null (No Fill, Automatic) matches only null. */
export function sameColor(a: Color | null, b: Color | null, theme: ColorTheme): boolean {
  if (a === null || b === null) return a === b;
  return colorHex(a, theme) === colorHex(b, theme);
}

/** A cell's fill colour as Sort and Filter see it; null for No Fill. */
export function fillColor(style: Readonly<CellStyle>): Color | null {
  const fill = style.fill;
  return fill ? fill.color : null;
}

/** The style a cell shows: its own, else its row's, else its column's. */
export function cellStyle(
  sheet: Sheet,
  row: number,
  col: number,
  styles: StyleTable,
): Readonly<CellStyle> {
  const id =
    getCell(sheet, row, col)?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
  return getStyle(styles, id);
}

/**
 * The distinct fill or font colours along one column of `range` (one row
 * when `byColumns`), in the order they first appear, null among them for
 * No Cell Color or Automatic: what the Sort dialog's Order list offers.
 */
export function colorsInLine(
  sheet: Sheet,
  range: RangeRef,
  line: number,
  kind: 'cellColor' | 'fontColor',
  options: { styles: StyleTable; theme: ColorTheme; byColumns?: boolean },
): (Color | null)[] {
  const { styles, theme, byColumns = false } = options;
  const found: (Color | null)[] = [];
  const seen = new Set<string>();
  const first = byColumns ? range.left : range.top;
  const last = byColumns ? range.right : range.bottom;
  for (let i = first; i <= last; i++) {
    const style = byColumns ? cellStyle(sheet, line, i, styles) : cellStyle(sheet, i, line, styles);
    const color = kind === 'cellColor' ? fillColor(style) : style.fontColor;
    const key = color === null ? '' : colorHex(color, theme);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(color);
  }
  return found;
}
