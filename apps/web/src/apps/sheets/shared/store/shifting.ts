import type { ShiftEdit } from '../engine/adjust';
import type { Engine } from '../engine/engine';
import { wouldPushOff } from '../engine/structure';
import { MAX_COLS, MAX_ROWS, type RangeRef } from '../model/address';
import type { Sheet } from '../model/sheet';
import { styleIdAt } from '../model/styleAt';

import { isWholeColumns, isWholeRows } from './selection';
import { sheetOf, type Tx } from './tx';

/**
 * Inserting and deleting cells, rows and columns, as Home's Insert and
 * Delete, Ctrl++ and Ctrl+- and Insert Copied Cells do: the cells beyond
 * shift, formulas pointing at them follow, and Excel's refusals when the
 * cells would fall off the sheet or a merged cell would be cut in two.
 */

/** How the cells around an insert or delete make room or close up. */
export type ShiftWay = 'right' | 'down' | 'left' | 'up' | 'rows' | 'cols';

export const PUSHED_OFF =
  "To prevent possible loss of data, Sheets can't shift nonblank cells off of the worksheet. " +
  'Select another cell to insert new cells or delete data from the end of your worksheet.';
export const SPLITS_MERGE = "We can't do that to a merged cell.";
export const MULTIPLE_RANGES = "This command can't be used on multiple selections.";
export const OVERLAPPING = "This command can't be used on overlapping selections.";

/**
 * A feature's part in inserting and deleting cells: what it refuses, and
 * what it moves along with them (tables, say). Features put theirs in the
 * store's `shifters`.
 */
export interface Shifter {
  /** Why `edit` can't be made, in Excel's words, or null when it can. */
  problem(sheet: Sheet, edit: ShiftEdit): string | null;
  /**
   * Looks at the sheet before the cells move and says what to change once
   * they have: through the engine, in the same structure change, then
   * through the transaction.
   */
  prepare(sheet: Sheet, edit: ShiftEdit): ShiftFollowUp;
}

/** What a Shifter changes after the cells move. */
export interface ShiftFollowUp {
  engine?: (engine: Engine) => void;
  tx?: (tx: Tx) => void;
}

/** The engine edit that inserts or deletes `range` the `way` given. */
export function shiftEditOf(
  sheetId: number,
  range: RangeRef,
  way: ShiftWay,
  insert: boolean,
): ShiftEdit {
  const type = insert ? 'insert' : 'delete';
  const rows = range.bottom - range.top + 1;
  const cols = range.right - range.left + 1;
  switch (way) {
    case 'rows':
      return { type, sheetId, axis: 'rows', at: range.top, count: rows };
    case 'cols':
      return { type, sheetId, axis: 'cols', at: range.left, count: cols };
    case 'down':
    case 'up':
      return {
        type,
        sheetId,
        axis: 'rows',
        at: range.top,
        count: rows,
        span: { start: range.left, end: range.right },
      };
    case 'right':
    case 'left':
      return {
        type,
        sheetId,
        axis: 'cols',
        at: range.left,
        count: cols,
        span: { start: range.top, end: range.bottom },
      };
  }
}

/** Whole rows or columns selected insert or delete as such, whatever way was asked. */
export function wayFor(range: RangeRef, way: ShiftWay): ShiftWay {
  if (isWholeRows(range)) return 'rows';
  if (isWholeColumns(range)) return 'cols';
  return way;
}

/**
 * Whether shifting part of the rows or columns would cut a merged cell in
 * two, which Excel refuses: the merge reaches outside the shifting band, or
 * straddles where the shift starts or, deleting, where it ends.
 */
function splitsMerge(sheet: Sheet, edit: ShiftEdit): boolean {
  const { span } = edit;
  if (!span) return false;
  const rows = edit.axis === 'rows';
  const end = edit.at + edit.count - 1;
  return sheet.merges.some((merge) => {
    const [first, last] = rows ? [merge.top, merge.bottom] : [merge.left, merge.right];
    const [from, to] = rows ? [merge.left, merge.right] : [merge.top, merge.bottom];
    if (to < span.start || from > span.end || last < edit.at) return false;
    if (from < span.start || to > span.end) return true;
    if (first < edit.at) return true;
    return edit.type === 'delete' && first <= end && last > end;
  });
}

/** Why `edit` can't be made, in Excel's words, or null when it can. */
export function shiftProblem(
  sheet: Sheet,
  edit: ShiftEdit,
  shifters: readonly Shifter[] = [],
): string | null {
  if (wouldPushOff(sheet, edit)) return PUSHED_OFF;
  if (splitsMerge(sheet, edit)) return SPLITS_MERGE;
  for (const shifter of shifters) {
    const problem = shifter.problem(sheet, edit);
    if (problem) return problem;
  }
  return null;
}

/**
 * Inserts or deletes as `edit` says, giving inserted cells the formatting
 * of the cells before them (above, or to the left), as Excel does, and
 * letting `shifters` move what they keep along with the cells.
 */
export function shift(tx: Tx, edit: ShiftEdit, shifters: readonly Shifter[] = []): void {
  const followUps = tx.structure((engine) => {
    const sheet = sheetOf(engine.workbook, edit.sheetId);
    const prepared = shifters.map((shifter) => shifter.prepare(sheet, edit));
    if (edit.axis === 'rows') {
      if (edit.type === 'insert') engine.insertRows(edit.sheetId, edit.at, edit.count, edit.span);
      else engine.deleteRows(edit.sheetId, edit.at, edit.count, edit.span);
    } else if (edit.type === 'insert')
      engine.insertCols(edit.sheetId, edit.at, edit.count, edit.span);
    else engine.deleteCols(edit.sheetId, edit.at, edit.count, edit.span);
    for (const followUp of prepared) followUp.engine?.(engine);
    return prepared;
  });
  if (edit.type === 'insert' && edit.at > 0) formatLikeBefore(tx, edit);
  for (const followUp of followUps) followUp.tx?.(tx);
}

function formatLikeBefore(tx: Tx, edit: ShiftEdit): void {
  const sheet = sheetOf(tx.workbook, edit.sheetId);
  const rows = edit.axis === 'rows';
  const before = edit.at - 1;
  const lineStyle = (rows ? sheet.rowStyles : sheet.colStyles).get(before);
  if (!edit.span && lineStyle !== undefined)
    for (let i = 0; i < edit.count; i++)
      if (rows) tx.setRowStyle(edit.sheetId, edit.at + i, lineStyle);
      else tx.setColStyle(edit.sheetId, edit.at + i, lineStyle);
  // The styled cells of the line before, within the span.
  const start = edit.span?.start ?? 0;
  const end = edit.span?.end ?? (rows ? MAX_COLS : MAX_ROWS) - 1;
  const across: number[] = [];
  if (rows) {
    for (const col of sheet.cells.get(before)?.keys() ?? []) across.push(col);
  } else {
    for (const [row, cols] of sheet.cells) if (cols.has(before)) across.push(row);
  }
  for (const other of across) {
    if (other < start || other > end) continue;
    const id = rows ? styleIdAt(sheet, before, other) : styleIdAt(sheet, other, before);
    for (let i = 0; i < edit.count; i++) {
      const row = rows ? edit.at + i : other;
      const col = rows ? other : edit.at + i;
      if (styleIdAt(sheet, row, col) !== id) tx.setStyleId(edit.sheetId, row, col, id);
    }
  }
}

/** Whether ranges share a row (for rows) or a column, which shifting each in turn can't do. */
export function overlapAlong(ranges: readonly RangeRef[], way: ShiftWay): boolean {
  const rows = way === 'rows' || way === 'down' || way === 'up';
  const spans = ranges
    .map((range) => (rows ? [range.top, range.bottom] : [range.left, range.right]))
    .sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
  return spans.some((span, index) => index > 0 && (span[0] ?? 0) <= (spans[index - 1]?.[1] ?? -1));
}
