import { MAX_COLS, MAX_ROWS, type CellRef, type RangeRef } from './address';
import type { Sheet } from './sheet';
import type { CellValue } from './values';

/**
 * One stored cell. A cell is stored when it holds a constant, a formula, a
 * spilled value or just a style; an empty cell with the default style isn't.
 */
export interface Cell {
  /**
   * The formula, without its leading `=`, as Excel's `.xlsx` stores it:
   * en-US syntax, upper-case function names and references, as
   * `SUM(A1:A3)*2`. Absent for constants. Change it through the engine,
   * which keeps `value` and the dependency graph in step.
   */
  formula?: string;
  /** The constant, or the formula's last calculated value; null when empty. */
  value: CellValue;
  /** Id in the workbook's style table; absent is style 0, Normal. */
  style?: number;
  /** On a formula whose array result spilled: the size it covers, itself included. */
  spill?: { rows: number; cols: number };
  /**
   * On a cell showing part of another cell's spilled array: that cell. It is
   * read-only; typing into it blocks the spill (#SPILL!).
   */
  spillFrom?: CellRef;
}

export function getCell(sheet: Sheet, row: number, col: number): Cell | undefined {
  return sheet.cells.get(row)?.get(col);
}

/** The value a cell shows; null when empty. */
export function getValue(sheet: Sheet, row: number, col: number): CellValue {
  return sheet.cells.get(row)?.get(col)?.value ?? null;
}

/** Stores `cell` at a position, replacing whatever was there. */
export function putCell(sheet: Sheet, row: number, col: number, cell: Cell): void {
  let cols = sheet.cells.get(row);
  if (!cols) sheet.cells.set(row, (cols = new Map<number, Cell>()));
  cols.set(col, cell);
}

export function removeCell(sheet: Sheet, row: number, col: number): void {
  const cols = sheet.cells.get(row);
  if (!cols) return;
  cols.delete(col);
  if (!cols.size) sheet.cells.delete(row);
}

/** Whether a cell holds nothing worth storing: no value, formula, spill or style. */
export function isEmptyCell(cell: Cell): boolean {
  return (
    cell.value === null &&
    cell.formula === undefined &&
    !cell.style &&
    cell.spill === undefined &&
    cell.spillFrom === undefined
  );
}

/** Whether a cell shows something: a value, or a formula (whose value may be ""). */
export function hasContent(cell: Cell | undefined): boolean {
  return cell !== undefined && (cell.value !== null || cell.formula !== undefined);
}

/**
 * Visits the stored cells inside `range`, in no particular order, stopping
 * when `visit` returns false. It costs the number of stored rows or the
 * range's height, whichever is less, so a whole column is cheap.
 */
export function forEachCellIn(
  sheet: Sheet,
  range: RangeRef,
  visit: (cell: Cell, row: number, col: number) => unknown,
): void {
  const height = range.bottom - range.top + 1;
  const width = range.right - range.left + 1;
  const visitRow = (row: number, cols: Map<number, Cell>): boolean => {
    if (width <= cols.size) {
      for (let col = range.left; col <= range.right; col++) {
        const cell = cols.get(col);
        if (cell && visit(cell, row, col) === false) return false;
      }
    } else {
      for (const [col, cell] of cols)
        if (col >= range.left && col <= range.right && visit(cell, row, col) === false)
          return false;
    }
    return true;
  };
  if (height <= sheet.cells.size) {
    for (let row = range.top; row <= range.bottom; row++) {
      const cols = sheet.cells.get(row);
      if (cols && !visitRow(row, cols)) return;
    }
  } else {
    for (const [row, cols] of sheet.cells)
      if (row >= range.top && row <= range.bottom && !visitRow(row, cols)) return;
  }
}

/** The stored rows inside `range`, top to bottom. */
export function rowsIn(sheet: Sheet, top = 0, bottom = MAX_ROWS - 1): number[] {
  const rows: number[] = [];
  for (const row of sheet.cells.keys()) if (row >= top && row <= bottom) rows.push(row);
  return rows.sort((a, b) => a - b);
}

/** A row's stored cells, left to right. */
export function rowCells(sheet: Sheet, row: number): [col: number, cell: Cell][] {
  const cols = sheet.cells.get(row);
  return cols ? [...cols].sort((a, b) => a[0] - b[0]) : [];
}

/**
 * The used range, as Ctrl+End finds it: from A1's side to the last row and
 * column holding any stored cell (formatting included). Undefined for an
 * empty sheet.
 */
export function usedRange(sheet: Sheet): RangeRef | undefined {
  let top = Infinity;
  let left = Infinity;
  let bottom = -1;
  let right = -1;
  for (const [row, cols] of sheet.cells) {
    if (!cols.size) continue;
    top = Math.min(top, row);
    bottom = Math.max(bottom, row);
    for (const col of cols.keys()) {
      if (col < left) left = col;
      if (col > right) right = col;
    }
  }
  return bottom < 0 ? undefined : { top, left, bottom, right };
}

/**
 * Where Ctrl+arrow lands from a cell moving by `dRow`/`dCol` (one of them
 * ±1): to the end of the run of filled cells it is in, or else to the next
 * filled cell, or else to the sheet's edge.
 */
export function dataEdge(
  sheet: Sheet,
  row: number,
  col: number,
  dRow: number,
  dCol: number,
): CellRef {
  const vertical = dRow !== 0;
  const step = vertical ? Math.sign(dRow) : Math.sign(dCol);
  const filled = new Set<number>();
  if (vertical) {
    for (const [r, cols] of sheet.cells) if (hasContent(cols.get(col))) filled.add(r);
  } else {
    const cols = sheet.cells.get(row);
    if (cols) for (const [c, cell] of cols) if (hasContent(cell)) filled.add(c);
  }
  const at = vertical ? row : col;
  const last = (vertical ? MAX_ROWS : MAX_COLS) - 1;
  const place = (pos: number): CellRef => (vertical ? { row: pos, col } : { row, col: pos });
  if (at + step < 0 || at + step > last) return place(at);
  if (filled.has(at) && filled.has(at + step)) {
    let pos = at;
    while (filled.has(pos + step)) pos += step;
    return place(pos);
  }
  let next = step > 0 ? Infinity : -Infinity;
  for (const pos of filled)
    if (step > 0 ? pos > at && pos < next : pos < at && pos > next) next = pos;
  return place(Number.isFinite(next) ? next : step > 0 ? last : 0);
}
