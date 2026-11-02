import { printTableSpec } from '../../shared/engine/structured';
import { MAX_ROWS } from '../../shared/model/address';
import { forEachCellIn, hasContent } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import {
  tableDataRange,
  type Table,
  type TableColumn,
  type TotalsFunction,
} from '../../shared/model/table';

import { withRange, type CellShift, type CellWrite } from './edits';
import { headerText } from './names';

/** A total row function other than a custom formula. */
export type SubtotalFunction = Exclude<TotalsFunction, 'custom'>;

/** SUBTOTAL's function numbers for the total row, the 10x ones that skip hidden rows. */
export const SUBTOTAL_CODES: Readonly<Record<SubtotalFunction, number>> = Object.freeze({
  average: 101,
  countNums: 102,
  count: 103,
  max: 104,
  min: 105,
  stdDev: 107,
  sum: 109,
  var: 110,
});

/** The total row's drop-down, in Excel's order, with None first. */
export const TOTALS_MENU: readonly { fn: SubtotalFunction | null; label: string }[] = [
  { fn: null, label: 'None' },
  { fn: 'average', label: 'Average' },
  { fn: 'count', label: 'Count' },
  { fn: 'countNums', label: 'Count Numbers' },
  { fn: 'max', label: 'Max' },
  { fn: 'min', label: 'Min' },
  { fn: 'sum', label: 'Sum' },
  { fn: 'stdDev', label: 'StdDev' },
  { fn: 'var', label: 'Var' },
];

/** The formula a total row cell holds for `fn` under `column`, as `SUBTOTAL(109,[Sales])`. */
export function totalsFormula(fn: SubtotalFunction, column: string): string {
  const spec = printTableSpec({ items: [], first: column });
  return `SUBTOTAL(${String(SUBTOTAL_CODES[fn])},${spec})`;
}

/** What a total row cell under `column` holds: its function, label or custom formula. */
export function totalsInput(column: TableColumn): CellWrite['input'] {
  const fn = column.totalsFunction;
  if (fn === 'custom') return column.totalsFormula ? { formula: column.totalsFormula } : null;
  if (fn) return { formula: totalsFormula(fn, column.name) };
  return column.totalsLabel ?? null;
}

/** A table change and the cell edits that go with it. */
export interface TableEdit {
  table: Table;
  /** Cells to shift first, before the table takes its new range. */
  shift?: CellShift;
  cells: CellWrite[];
}

function hasNumbers(sheet: Sheet, table: Table, col: number): boolean {
  const data = tableDataRange(table);
  if (!data) return false;
  const hit = { found: false };
  forEachCellIn(sheet, { ...data, left: col, right: col }, (cell) => {
    hit.found = typeof cell.value === 'number';
    return !hit.found;
  });
  return hit.found;
}

/**
 * Table Design > Total Row: turns the table's total row on or off. Turned
 * on, it shows what it showed before or, the first time, "Total" under the
 * first column and Sum (Count without numbers) under the last; cells
 * below the table shift down to make room. Turned off, its cells clear
 * and its functions are kept for next time.
 */
export function setTotalsRow(
  sheet: Sheet,
  table: Table,
  on: boolean,
): TableEdit | { error: string } {
  if (on === table.totalsRow) return { table, cells: [] };
  const { range } = table;
  if (!on) {
    const row = range.bottom;
    const cells = table.columns.map((_, i) => ({ row, col: range.left + i, input: null }));
    return { table: withRange(table, { ...range, bottom: row - 1 }, false), cells };
  }
  const row = range.bottom + 1;
  if (row >= MAX_ROWS)
    return { error: "Microsoft Excel can't add a total row at the end of the sheet." };
  let columns = table.columns;
  const remembered = columns.some(
    (column) => column.totalsFunction !== undefined || column.totalsLabel !== undefined,
  );
  if (!remembered) {
    const last = columns.length - 1;
    const fn = hasNumbers(sheet, table, range.right) ? 'sum' : 'count';
    columns = columns.map((column, i) => {
      if (i === last) return { ...column, totalsFunction: fn };
      return i === 0 ? { ...column, totalsLabel: 'Total' } : column;
    });
  }
  const next = withRange({ ...table, columns }, { ...range, bottom: row }, true);
  const cells = columns.map((column, i) => ({
    row,
    col: range.left + i,
    input: totalsInput(column),
  }));
  const hit = { full: false };
  forEachCellIn(sheet, { ...range, top: row, bottom: row }, (cell) => {
    hit.full = hasContent(cell);
    return !hit.full;
  });
  const shift = { row, left: range.left, right: range.right, count: 1 };
  return hit.full ? { table: next, cells, shift } : { table: next, cells };
}

/**
 * The total row's drop-down under column `index`: a function, or null
 * for None. A label typed there is dropped.
 */
export function setTotalsFunction(
  table: Table,
  index: number,
  fn: SubtotalFunction | null,
): TableEdit {
  const columns = table.columns.map((column, i) => {
    if (i !== index) return column;
    const { totalsFunction: _f, totalsLabel: _l, totalsFormula: _c, ...rest } = column;
    return fn ? { ...rest, totalsFunction: fn } : rest;
  });
  const next = { ...table, columns };
  const column = columns[index];
  if (!table.totalsRow || !column) return { table: next, cells: [] };
  const cell = {
    row: table.range.bottom,
    col: table.range.left + index,
    input: totalsInput(column),
  };
  return { table: next, cells: [cell] };
}

/**
 * Column `index` after its total row cell was typed into: a formula
 * becomes a custom total (or the function it spells), text a label.
 */
export function typedTotals(table: Table, index: number, input: CellWrite['input']): Table {
  const columns = table.columns.map((column, i) => {
    if (i !== index) return column;
    const { totalsFunction: _f, totalsLabel: _l, totalsFormula: _c, ...rest } = column;
    if (input !== null && typeof input === 'object' && 'formula' in input) {
      const formula = input.formula.replace(/^=/, '');
      const fn = (Object.keys(SUBTOTAL_CODES) as SubtotalFunction[]).find(
        (key) => totalsFormula(key, column.name).toUpperCase() === formula.toUpperCase(),
      );
      return fn
        ? { ...rest, totalsFunction: fn }
        : { ...rest, totalsFunction: 'custom' as const, totalsFormula: formula };
    }
    return input === null || input === '' ? rest : { ...rest, totalsLabel: headerText(input) };
  });
  return { ...table, columns };
}
