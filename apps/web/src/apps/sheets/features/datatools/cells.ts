import type { CellInput } from '../../shared/engine/engine';
import { formatValue } from '../../shared/format/numberFormat';
import type { RangeRef } from '../../shared/model/address';
import { forEachCellIn, getCell, hasContent } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle } from '../../shared/model/styles';
import type { Workbook } from '../../shared/model/workbook';

/**
 * One cell a data tool changes: what goes in it and, when it changes, its
 * style id or number format. Apply each through the engine's `setCell`,
 * then the style.
 */
export interface CellWrite {
  row: number;
  col: number;
  input: CellInput;
  /** The style id the cell takes; absent leaves its style alone. */
  style?: number;
  /** A number format to apply over the cell's style, as `@` or `m/d/yyyy`. */
  format?: string;
}

/** The text a cell shows in its number format, which is what the data tools work on. */
export function displayText(workbook: Workbook, sheet: Sheet, row: number, col: number): string {
  const cell = getCell(sheet, row, col);
  const value = cell?.value ?? null;
  if (value === null) return '';
  const style = getStyle(workbook.styles, cell?.style);
  return formatValue(value, style.numFmt, {
    dateSystem: workbook.date1904 ? 1904 : 1900,
  }).text;
}

/** Whether any cell inside `range` holds a value or formula. */
export function anyContent(sheet: Sheet, range: RangeRef): boolean {
  if (range.top > range.bottom || range.left > range.right) return false;
  let found = false;
  forEachCellIn(sheet, range, (cell) => {
    found = hasContent(cell);
    return !found;
  });
  return found;
}
