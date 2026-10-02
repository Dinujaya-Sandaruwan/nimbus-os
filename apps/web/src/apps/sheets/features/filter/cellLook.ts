import { normalizeHex, shadeHex, type ColorTheme } from '@/components/office/color';
import type { ThemeColors } from '@/components/office/theme';

import { type DateSystem, serialToParts, type DateTimeParts } from '../../shared/format/dates';
import { formatKind } from '../../shared/format/formatCode';
import { formatValue } from '../../shared/format/numberFormat';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle, type CellStyle, type Color, type StyleTable } from '../../shared/model/styles';
import type { Workbook } from '../../shared/model/workbook';
import type { CellValue } from '../../shared/model/values';

/**
 * What filters see of a cell: its value, the text its number format shows,
 * whether it is a date, and its fill and font colours as `#rrggbb`.
 */

/** Everything filtering needs from the workbook, and the day it counts from. */
export interface FilterContext {
  styles: StyleTable;
  theme: ColorTheme;
  dateSystem: DateSystem;
  /** Today as a serial date, which Today, This Week and the rest count from. */
  today: number;
  /** The conditional-format icon shown in a cell, for Filter by Icon. */
  iconAt?: (row: number, col: number) => { iconSet: string; iconId: number } | undefined;
}

/** A context for filtering `workbook`'s sheets on serial date `today`. */
export function filterContext(workbook: Workbook, today: number): FilterContext {
  return {
    styles: workbook.styles,
    theme: workbook.theme,
    dateSystem: workbook.date1904 ? 1904 : 1900,
    today: Math.floor(today),
  };
}

/** A cell as filters compare it. */
export interface CellLook {
  value: CellValue;
  /** What the cell shows, as its number format draws it. */
  text: string;
  /** A number shown with a date or time format; its date parts. */
  date?: DateTimeParts;
}

/** The style a cell is drawn with: its own, else its row's, else its column's. */
export function cellStyle(
  sheet: Sheet,
  row: number,
  col: number,
  styles: StyleTable,
): Readonly<CellStyle> {
  const id =
    sheet.cells.get(row)?.get(col)?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
  return getStyle(styles, id);
}

export function cellLook(sheet: Sheet, row: number, col: number, ctx: FilterContext): CellLook {
  const value = sheet.cells.get(row)?.get(col)?.value ?? null;
  if (value === null) return { value, text: '' };
  const { numFmt } = cellStyle(sheet, row, col, ctx.styles);
  const text = formatValue(value, numFmt, { dateSystem: ctx.dateSystem }).text;
  if (typeof value !== 'number' || formatKind(numFmt) !== 'date') return { value, text };
  const date = serialToParts(value, ctx.dateSystem);
  return date ? { value, text, date } : { value, text };
}

/** The theme colours by the index a cell's `theme` attribute gives, light before dark. */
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

/**
 * A model colour as `#rrggbb` (lower case), its theme colour looked up and
 * tinted, so a theme colour and the same RGB match. Null stays null.
 */
export function resolveSheetColor(color: Color | null, theme: ColorTheme): string | null {
  if (color === null) return null;
  if (typeof color === 'string') return normalizeHex(color)?.toLowerCase() ?? null;
  const key = THEME_INDEX[color.theme];
  const base = (key && normalizeHex(theme.colors[key])) ?? '#000000';
  return shadeHex(base, (color.tint ?? 0) * 100).toLowerCase();
}

/** A cell's fill colour, resolved; null for No Fill. */
export function cellFillColor(
  sheet: Sheet,
  row: number,
  col: number,
  ctx: FilterContext,
): string | null {
  const { fill } = cellStyle(sheet, row, col, ctx.styles);
  return fill ? resolveSheetColor(fill.color, ctx.theme) : null;
}

/** A cell's font colour, resolved; null for Automatic. */
export function cellFontColor(
  sheet: Sheet,
  row: number,
  col: number,
  ctx: FilterContext,
): string | null {
  return resolveSheetColor(cellStyle(sheet, row, col, ctx.styles).fontColor, ctx.theme);
}
