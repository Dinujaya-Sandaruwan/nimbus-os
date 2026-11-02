import { MAX_COLS, MAX_ROWS, intersect, type RangeRef } from '../../shared/model/address';
import { getCell, hasContent, usedRange } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { StyleTable } from '../../shared/model/styles';
import { tableAt, type Table } from '../../shared/model/table';

import { cellStyle } from './colors';

/** Excel's message when a sort or filter has nothing to work on. */
export const NO_RANGE_MESSAGE =
  "This can't be applied to the selected range. Select a single cell in a range and try again.";

/** Excel's message when Sort is asked to work on more than one range at once. */
export const MULTIPLE_SELECTIONS_MESSAGE = 'This command cannot be used on multiple selections.';

function rowHasContent(sheet: Sheet, row: number, left: number, right: number): boolean {
  const cols = sheet.cells.get(row);
  if (!cols) return false;
  if (cols.size < right - left + 1) {
    for (const [col, cell] of cols)
      if (col >= left && col <= right && hasContent(cell)) return true;
    return false;
  }
  for (let col = left; col <= right; col++) if (hasContent(cols.get(col))) return true;
  return false;
}

function colHasContent(sheet: Sheet, col: number, top: number, bottom: number): boolean {
  if (sheet.cells.size < bottom - top + 1) {
    for (const [row, cols] of sheet.cells)
      if (row >= top && row <= bottom && hasContent(cols.get(col))) return true;
    return false;
  }
  for (let row = top; row <= bottom; row++) if (hasContent(getCell(sheet, row, col))) return true;
  return false;
}

/**
 * The current region around `range`, as Ctrl+Shift+* selects it: grown
 * one line at a time while the row or column bordering it, corners
 * included, holds something, until it is bounded by blank rows and
 * columns or the sheet's edges.
 */
export function currentRegion(sheet: Sheet, range: RangeRef): RangeRef {
  let { top, left, bottom, right } = range;
  let grew = true;
  while (grew) {
    grew = false;
    const l = Math.max(0, left - 1);
    const r = Math.min(MAX_COLS - 1, right + 1);
    while (top > 0 && rowHasContent(sheet, top - 1, l, r)) {
      top--;
      grew = true;
    }
    while (bottom < MAX_ROWS - 1 && rowHasContent(sheet, bottom + 1, l, r)) {
      bottom++;
      grew = true;
    }
    const t = Math.max(0, top - 1);
    const b = Math.min(MAX_ROWS - 1, bottom + 1);
    while (left > 0 && colHasContent(sheet, left - 1, t, b)) {
      left--;
      grew = true;
    }
    while (right < MAX_COLS - 1 && colHasContent(sheet, right + 1, t, b)) {
      right++;
      grew = true;
    }
  }
  return { top, left, bottom, right };
}

function isEmptyRange(sheet: Sheet, range: RangeRef): boolean {
  for (let row = range.top; row <= range.bottom; row++)
    if (rowHasContent(sheet, row, range.left, range.right)) return false;
  return true;
}

/** What Sort works on, found from the selection. */
export interface SortTarget {
  /** The cells to sort, header row included when there is one. */
  range: RangeRef;
  /**
   * Whether the first row is a header: fixed for a table or an
   * AutoFilter (whose header the Sort dialog shows ticked and greyed),
   * else a guess the dialog's My data has headers box starts on.
   */
  header: boolean;
  /** The table or AutoFilter range sorted, which decides the header. */
  owner?: { kind: 'table'; table: Table } | { kind: 'autoFilter' };
  /**
   * When the selection has data beside it: the current region, which the
   * Sort Warning offers (Expand the selection) instead of `range`.
   */
  expanded?: RangeRef;
}

/**
 * The range Data > Sort works on, as Excel picks it: a table or the
 * AutoFilter holding the active cell; for a single cell, its current
 * region; for a selected range, that range trimmed to the used cells,
 * with `expanded` set when data lies to its left or right.
 */
export function sortTarget(
  sheet: Sheet,
  ranges: readonly RangeRef[],
  styles: StyleTable,
): SortTarget | { error: string } {
  if (ranges.length !== 1) return { error: MULTIPLE_SELECTIONS_MESSAGE };
  const [selection] = ranges as [RangeRef];
  const single = selection.top === selection.bottom && selection.left === selection.right;

  const table = tableAt(sheet.tables, selection.top, selection.left);
  if (table && (single || intersect(selection, table.range))) {
    const range = { ...table.range };
    if (table.totalsRow) range.bottom--;
    if (range.bottom < range.top + (table.headerRow ? 1 : 0)) return { error: NO_RANGE_MESSAGE };
    return { range, header: table.headerRow, owner: { kind: 'table', table } };
  }
  const filter = sheet.autoFilter;
  if (filter && single && intersect(selection, filter.range))
    return { range: { ...filter.range }, header: true, owner: { kind: 'autoFilter' } };

  if (single) {
    const range = currentRegion(sheet, selection);
    if (isEmptyRange(sheet, range)) return { error: NO_RANGE_MESSAGE };
    return { range, header: guessHeader(sheet, range, styles) };
  }
  const used = usedRange(sheet);
  const range = used && intersect(selection, used);
  if (!range || isEmptyRange(sheet, range)) return { error: NO_RANGE_MESSAGE };
  const region = currentRegion(sheet, range);
  const target: SortTarget = { range, header: guessHeader(sheet, range, styles) };
  if (region.left < range.left || region.right > range.right) target.expanded = region;
  return target;
}

const HEADER_LOOK = [
  'bold',
  'italic',
  'underline',
  'fontName',
  'fontSize',
  'fontColor',
  'fill',
  'borderBottom',
] as const;

/**
 * Whether the first row of `range` (first column when `byColumns`) looks
 * like a header, as Excel guesses when the Sort dialog opens: it is
 * formatted unlike the row under it, or it holds text above a number,
 * logical or error.
 */
export function guessHeader(
  sheet: Sheet,
  range: RangeRef,
  styles: StyleTable,
  byColumns = false,
): boolean {
  const lines = byColumns ? range.right - range.left + 1 : range.bottom - range.top + 1;
  if (lines < 2) return false;
  const first = byColumns ? range.top : range.left;
  const last = byColumns ? range.bottom : range.right;
  let filled = false;
  for (let i = first; i <= last; i++) {
    const [r1, c1, r2, c2] = byColumns
      ? [i, range.left, i, range.left + 1]
      : [range.top, i, range.top + 1, i];
    const head = getCell(sheet, r1, c1);
    if (!hasContent(head)) continue;
    filled = true;
    const below = getCell(sheet, r2, c2)?.value ?? null;
    if (typeof head?.value === 'string' && below !== null && typeof below !== 'string') return true;
  }
  if (!filled) return false;
  for (let i = first; i <= last; i++) {
    const [r1, c1, r2, c2] = byColumns
      ? [i, range.left, i, range.left + 1]
      : [range.top, i, range.top + 1, i];
    const a = cellStyle(sheet, r1, c1, styles);
    const b = cellStyle(sheet, r2, c2, styles);
    if (HEADER_LOOK.some((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]))) return true;
  }
  return false;
}
