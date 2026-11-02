import { cellRange, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';

/**
 * Where AutoSum looks for the numbers to total, as Excel guesses: up the
 * column from the cell, else along the row to its left, through numbers
 * and blanks between them, stopping at text, the sheet's edge or a cell
 * that already totals (a SUM or SUBTOTAL), which ends a block.
 */

/** What a cell counts as for the guess. */
type Kind = 'number' | 'blank' | 'total' | 'other';

function kindOf(sheet: Sheet, row: number, col: number): Kind {
  const cell = getCell(sheet, row, col);
  if (!cell || (cell.value === null && cell.formula === undefined)) return 'blank';
  if (cell.formula !== undefined && /^\s*(SUM|SUBTOTAL)\(/i.test(cell.formula)) return 'total';
  return typeof cell.value === 'number' ? 'number' : 'other';
}

/**
 * The run of numbers next to a cell, walking away from it by `dRow` and
 * `dCol`: from the first number met (blanks right next to the cell
 * skipped) to the last before something that isn't a number or a blank.
 */
function runFrom(sheet: Sheet, row: number, col: number, dRow: number, dCol: number) {
  let r = row + dRow;
  let c = col + dCol;
  while (r >= 0 && c >= 0 && kindOf(sheet, r, c) === 'blank') {
    r += dRow;
    c += dCol;
  }
  if (r < 0 || c < 0 || kindOf(sheet, r, c) !== 'number') return undefined;
  const near = { row: r, col: c };
  let far = near;
  for (;;) {
    r += dRow;
    c += dCol;
    if (r < 0 || c < 0) break;
    const kind = kindOf(sheet, r, c);
    if (kind === 'number') far = { row: r, col: c };
    else if (kind !== 'blank') break;
  }
  // Blanks between the cell and the numbers are taken in, as Excel's guess does.
  const start = dRow ? { row: row - 1, col } : { row, col: col - 1 };
  return {
    top: Math.min(far.row, start.row),
    left: Math.min(far.col, start.col),
    bottom: Math.max(far.row, start.row),
    right: Math.max(far.col, start.col),
  };
}

/** The range AutoSum totals for a total going in this cell, or undefined when it finds none. */
export function guessRange(sheet: Sheet, row: number, col: number): RangeRef | undefined {
  const up = row > 0 ? runFrom(sheet, row, col, -1, 0) : undefined;
  const left = col > 0 ? runFrom(sheet, row, col, 0, -1) : undefined;
  // Numbers straight above win; numbers straight to the left beat ones further up.
  if (up && left) {
    const aboveIsNumber = kindOf(sheet, row - 1, col) === 'number';
    const leftIsNumber = kindOf(sheet, row, col - 1) === 'number';
    return !aboveIsNumber && leftIsNumber ? left : up;
  }
  return up ?? left;
}

/** Whether any cell of a range holds a number. */
export function hasNumbers(sheet: Sheet, range: RangeRef): boolean {
  for (const [row, cols] of sheet.cells) {
    if (row < range.top || row > range.bottom) continue;
    for (const [col, cell] of cols)
      if (col >= range.left && col <= range.right && typeof cell.value === 'number') return true;
  }
  return false;
}

/** Whether every cell of a range is blank. */
export function isBlank(sheet: Sheet, range: RangeRef): boolean {
  for (let row = range.top; row <= range.bottom; row++)
    for (let col = range.left; col <= range.right; col++)
      if (kindOf(sheet, row, col) !== 'blank') return false;
  return true;
}

/** A total to write: where it goes and the range it totals. */
export interface Total {
  row: number;
  col: number;
  range: RangeRef;
}

/**
 * Where AutoSum puts totals for a selected range, as Excel does: a total
 * under each column of numbers, in the selection's last row when it is
 * empty, else in the row below; a range one row high totals to the right
 * instead. An empty last column as well gets row totals, and the corner
 * the grand total.
 */
export function totalsFor(sheet: Sheet, range: RangeRef): Total[] {
  const totals: Total[] = [];
  const oneRow = range.top === range.bottom;
  if (oneRow) {
    const lastBlank = range.right > range.left && isBlank(sheet, cellRange(range.top, range.right));
    const col = lastBlank ? range.right : range.right + 1;
    const span = { ...range, right: col - 1 };
    if (hasNumbers(sheet, span)) totals.push({ row: range.top, col, range: span });
    return totals;
  }
  const lastRowBlank = isBlank(sheet, { ...range, top: range.bottom });
  const lastColBlank =
    range.right > range.left && lastRowBlank && isBlank(sheet, { ...range, left: range.right });
  const row = lastRowBlank ? range.bottom : range.bottom + 1;
  const right = lastColBlank ? range.right - 1 : range.right;
  for (let col = range.left; col <= right; col++) {
    const column = { top: range.top, left: col, bottom: row - 1, right: col };
    if (hasNumbers(sheet, column)) totals.push({ row, col, range: column });
  }
  if (lastColBlank) {
    for (let r = range.top; r < row; r++) {
      const line = { top: r, left: range.left, bottom: r, right: right };
      if (hasNumbers(sheet, line)) totals.push({ row: r, col: range.right, range: line });
    }
    const all = { top: range.top, left: range.left, bottom: row - 1, right };
    if (hasNumbers(sheet, all)) totals.push({ row, col: range.right, range: all });
  }
  return totals;
}
