import type { RangeRef } from '../../shared/model/address';
import type { SortState } from '../../shared/model/sort';
import type { Table } from '../../shared/model/table';

import { calculatedCells } from './calculated';
import { filterRange, type CellWrite } from './edits';
import { newColumnName } from './names';

/**
 * Rows or columns inserted or deleted, as Engine.insertRows and friends
 * take them: `count` at `at`, across the whole sheet or, shifting cells,
 * only over `span` (columns for rows, rows for columns).
 */
export interface SheetShift {
  type: 'insert' | 'delete';
  axis: 'rows' | 'cols';
  at: number;
  count: number;
  span?: { start: number; end: number };
}

/** A sheet's tables after a shift, and the cells the new rows and columns get. */
export interface TablesShift {
  tables: Table[];
  /** Calculated formulas for inserted rows and headers for inserted columns, after the shift. */
  cells: CellWrite[];
}

/** Excel's refusal to shift some of a table's cells and not the rest. */
export const PARTIAL_SHIFT_ERROR =
  'This operation is not allowed. The operation is attempting to shift cells in a table on your worksheet.';

const ALONG = {
  rows: { start: 'top', end: 'bottom', crossStart: 'left', crossEnd: 'right' },
  cols: { start: 'left', end: 'right', crossStart: 'top', crossEnd: 'bottom' },
} as const;

/** Whether the shift moves some of the table's cells but not others across it. */
function splits(table: Table, shift: SheetShift): boolean {
  if (!shift.span) return false;
  const { end, crossStart, crossEnd } = ALONG[shift.axis];
  const { range } = table;
  if (range[end] < shift.at) return false;
  if (range[crossEnd] < shift.span.start || range[crossStart] > shift.span.end) return false;
  return range[crossStart] < shift.span.start || range[crossEnd] > shift.span.end;
}

function moved(table: Table, shift: SheetShift): boolean {
  if (!shift.span) return true;
  const { crossStart, crossEnd } = ALONG[shift.axis];
  return table.range[crossEnd] >= shift.span.start && table.range[crossStart] <= shift.span.end;
}

const offset = (range: RangeRef, dRow: number, dCol: number): RangeRef => ({
  top: range.top + dRow,
  left: range.left + dCol,
  bottom: range.bottom + dRow,
  right: range.right + dCol,
});

function sortBy(sort: SortState, dRow: number, dCol: number): SortState {
  const conditions = sort.conditions.map((c) => ({ ...c, ref: offset(c.ref, dRow, dCol) }));
  return { ...sort, range: offset(sort.range, dRow, dCol), conditions };
}

/** `table` moved whole, `dRow` rows down and `dCol` columns across, filter and sort with it. */
function movedBy(table: Table, dRow: number, dCol: number): Table {
  const next: Table = { ...table, range: offset(table.range, dRow, dCol) };
  if (table.sort) next.sort = sortBy(table.sort, dRow, dCol);
  if (table.autoFilter) {
    const { range, sort } = table.autoFilter;
    next.autoFilter = { ...table.autoFilter, range: offset(range, dRow, dCol) };
    if (sort) next.autoFilter.sort = sortBy(sort, dRow, dCol);
  }
  return next;
}

/** `table` over `range`, its filter's columns `map`ped (undefined drops one) and its sort let go. */
function reshaped(table: Table, range: RangeRef, map: (col: number) => number | undefined): Table {
  const next: Table = { ...table, range };
  delete next.sort;
  if (table.autoFilter) {
    const columns = table.autoFilter.columns.flatMap((column) => {
      const col = map(column.col);
      return col === undefined ? [] : [{ ...column, col }];
    });
    next.autoFilter = { range: filterRange(next), columns };
  }
  return next;
}

/**
 * The tables on a sheet after rows or columns are inserted or deleted, as
 * Excel moves them: rows inserted inside a table grow it and take its
 * calculated formulas, columns inserted inside one add Column1… columns,
 * and deleting all of a table's columns (or all of its rows with the
 * header) removes it. A table's data keeps at least one row. Refused when
 * shifting cells would split a table.
 */
export function shiftTables(
  tables: readonly Table[],
  shift: SheetShift,
): TablesShift | { error: string } {
  if (tables.some((table) => splits(table, shift))) return { error: PARTIAL_SHIFT_ERROR };
  const out: TablesShift = { tables: [], cells: [] };
  for (const table of tables) {
    if (!moved(table, shift)) {
      out.tables.push(table);
      continue;
    }
    const next =
      shift.axis === 'rows'
        ? shiftRows(table, shift, out.cells)
        : shiftCols(table, shift, out.cells);
    if (next) out.tables.push(next);
  }
  return out;
}

function shiftRows(table: Table, shift: SheetShift, cells: CellWrite[]): Table | undefined {
  const { range } = table;
  const { at, count } = shift;
  if (shift.type === 'insert') {
    if (at <= range.top) return movedBy(table, count, 0);
    if (at > range.bottom) return table;
    const next = reshaped(table, { ...range, bottom: range.bottom + count }, (col) => col);
    cells.push(...calculatedCells(next, at, at + count - 1));
    return next;
  }
  const end = at + count - 1;
  if (end < range.top) return movedBy(table, -count, 0);
  if (at > range.bottom) return table;
  const gone = (row: number) => row >= at && row <= end;
  const headerGone = table.headerRow && gone(range.top);
  const totalsGone = table.totalsRow && gone(range.bottom);
  const before = (row: number) => row - Math.max(0, Math.min(row, end + 1) - at);
  const dataTop = range.top + (table.headerRow ? 1 : 0);
  const dataBottom = range.bottom - (table.totalsRow ? 1 : 0);
  const kept = Array.from({ length: dataBottom - dataTop + 1 }, (_, i) => dataTop + i).filter(
    (row) => !gone(row),
  ).length;
  if (headerGone && kept === 0 && (totalsGone || !table.totalsRow)) return undefined;
  const headerRow = table.headerRow && !headerGone;
  const totalsRow = table.totalsRow && !totalsGone;
  const top = headerGone ? at : before(range.top);
  const rows = (headerRow ? 1 : 0) + Math.max(1, kept) + (totalsRow ? 1 : 0);
  const next = reshaped(
    { ...table, headerRow, totalsRow },
    { ...range, top, bottom: top + rows - 1 },
    (col) => col,
  );
  if (!headerRow) delete next.autoFilter;
  return next;
}

function shiftCols(table: Table, shift: SheetShift, cells: CellWrite[]): Table | undefined {
  const { range } = table;
  const { at, count } = shift;
  if (shift.type === 'insert') {
    if (at <= range.left) return movedBy(table, 0, count);
    if (at > range.right) return table;
    const index = at - range.left;
    const names = table.columns.map((column) => column.name);
    let id = Math.max(0, ...table.columns.map((column) => column.id));
    const added = Array.from({ length: count }, () => {
      const name = newColumnName(names);
      names.push(name);
      return { id: ++id, name };
    });
    const columns = [...table.columns.slice(0, index), ...added, ...table.columns.slice(index)];
    const next = reshaped({ ...table, columns }, { ...range, right: range.right + count }, (col) =>
      col >= index ? col + count : col,
    );
    if (table.headerRow)
      added.forEach((column, i) => cells.push({ row: range.top, col: at + i, input: column.name }));
    return next;
  }
  const end = at + count - 1;
  if (end < range.left) return movedBy(table, 0, -count);
  if (at > range.right) return table;
  const from = Math.max(at, range.left) - range.left;
  const to = Math.min(end, range.right) - range.left;
  const columns = table.columns.filter((_, i) => i < from || i > to);
  if (columns.length === 0) return undefined;
  const left = Math.min(range.left, at);
  return reshaped(
    { ...table, columns },
    { ...range, left, right: left + columns.length - 1 },
    (col) => (col < from ? col : col > to ? col - (to - from + 1) : undefined),
  );
}
