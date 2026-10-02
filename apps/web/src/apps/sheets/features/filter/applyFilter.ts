import { serialToDate, serialToParts } from '../../shared/format/dates';
import type { RangeRef } from '../../shared/model/address';
import type {
  AutoFilter,
  DynamicFilter,
  FilterColumn,
  FilterCriteria,
  Top10Filter,
} from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';

import {
  cellFillColor,
  cellFontColor,
  cellLook,
  resolveSheetColor,
  type FilterContext,
} from './cellLook';
import { customTest, valuesTest } from './criteria';
import { dynamicSpan, periodMonths } from './dynamicDates';

/**
 * Applying an AutoFilter: a row shows when its cell in every filtered
 * column passes that column's filter. Top 10 and the average filters weigh
 * every row of the range, not just the ones other columns leave showing.
 */

/** What applying a filter works out. */
export interface FilterResult {
  /** Data rows that fail, which the filter hides. */
  hidden: Set<number>;
  /** Data rows that pass, which it shows. */
  shown: Set<number>;
  /** The filter with Top 10's cut-off and the dynamic filters' bounds, as files keep them. */
  filter: AutoFilter;
}

/** The rows under a filter range's header row, top to bottom. */
export function dataRows(range: RangeRef): number[] {
  const rows: number[] = [];
  for (let row = range.top + 1; row <= range.bottom; row++) rows.push(row);
  return rows;
}

interface ColumnTest {
  test: (row: number) => boolean;
  /** The criteria with what applying them worked out. */
  criteria: FilterCriteria;
}

const numberAt = (sheet: Sheet, row: number, col: number) => {
  const value = sheet.cells.get(row)?.get(col)?.value;
  return typeof value === 'number' ? value : undefined;
};

function numbersIn(sheet: Sheet, rows: readonly number[], col: number): number[] {
  const numbers: number[] = [];
  for (const row of rows) {
    const value = numberAt(sheet, row, col);
    if (value !== undefined) numbers.push(value);
  }
  return numbers;
}

/** The value Top 10 cuts off at: rows on its side of it, ties included, pass. */
export function top10Cutoff(numbers: readonly number[], filter: Top10Filter): number | undefined {
  if (!numbers.length) return undefined;
  const sorted = [...numbers].sort((a, b) => (filter.top ? b - a : a - b));
  const wanted = filter.percent
    ? Math.floor((sorted.length * filter.value) / 100)
    : Math.floor(filter.value);
  return sorted[Math.min(Math.max(wanted, 1), sorted.length) - 1];
}

function dynamicTest(
  sheet: Sheet,
  col: number,
  rows: readonly number[],
  filter: DynamicFilter,
  ctx: FilterContext,
): ColumnTest {
  const at = (row: number) => numberAt(sheet, row, col);
  if (filter.type === 'aboveAverage' || filter.type === 'belowAverage') {
    const numbers = numbersIn(sheet, rows, col);
    const average = numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
    const above = filter.type === 'aboveAverage';
    return {
      test: (row) => {
        const value = at(row);
        return value !== undefined && (above ? value > average : value < average);
      },
      criteria: numbers.length ? { ...filter, value: average } : filter,
    };
  }
  const months = periodMonths(filter.type);
  if (months)
    return {
      test: (row) => {
        const value = at(row);
        const month = value === undefined ? undefined : serialToDate(value, ctx.dateSystem)?.month;
        return month !== undefined && months.includes(month);
      },
      criteria: filter,
    };
  const span = dynamicSpan(filter.type, ctx.today, ctx.dateSystem);
  if (!span) return { test: () => false, criteria: filter };
  return {
    test: (row) => {
      const value = at(row);
      return value !== undefined && value >= span.from && value < span.to;
    },
    criteria: { ...filter, value: span.from, maxValue: span.to },
  };
}

/** A test for one filtered column over the range's data rows. */
function columnTest(
  sheet: Sheet,
  range: RangeRef,
  column: FilterColumn,
  rows: readonly number[],
  ctx: FilterContext,
): ColumnTest | undefined {
  const { criteria } = column;
  if (!criteria) return undefined;
  const col = range.left + column.col;
  const look = (row: number) => cellLook(sheet, row, col, ctx);
  switch (criteria.kind) {
    case 'values': {
      const test = valuesTest(criteria);
      return { test: (row) => test(look(row)), criteria };
    }
    case 'custom': {
      const year = serialToParts(ctx.today, ctx.dateSystem)?.year ?? 2000;
      const test = customTest(criteria, ctx.dateSystem, year);
      return { test: (row) => test(look(row)), criteria };
    }
    case 'top10': {
      const cutoff = top10Cutoff(numbersIn(sheet, rows, col), criteria);
      if (cutoff === undefined) return { test: () => false, criteria };
      return {
        test: (row) => {
          const value = numberAt(sheet, row, col);
          return value !== undefined && (criteria.top ? value >= cutoff : value <= cutoff);
        },
        criteria: { ...criteria, filterValue: cutoff },
      };
    }
    case 'dynamic':
      return dynamicTest(sheet, col, rows, criteria, ctx);
    case 'color': {
      const target = resolveSheetColor(criteria.color, ctx.theme);
      const colorAt = criteria.cellColor ? cellFillColor : cellFontColor;
      return { test: (row) => colorAt(sheet, row, col, ctx) === target, criteria };
    }
    case 'icon':
      return {
        test: (row) => {
          const icon = ctx.iconAt?.(row, col);
          if (criteria.iconId === undefined) return icon === undefined;
          return icon?.iconSet === criteria.iconSet && icon.iconId === criteria.iconId;
        },
        criteria,
      };
  }
}

/**
 * Works out which data rows `filter` shows and hides on `sheet`. It
 * changes nothing; `showFilterResult` puts the result on the sheet.
 */
export function applyAutoFilter(
  sheet: Sheet,
  filter: AutoFilter,
  ctx: FilterContext,
): FilterResult {
  const rows = dataRows(filter.range);
  const tests: ColumnTest[] = [];
  const columns = filter.columns.map((column) => {
    const test = columnTest(sheet, filter.range, column, rows, ctx);
    if (!test) return column;
    tests.push(test);
    return { ...column, criteria: test.criteria };
  });
  const hidden = new Set<number>();
  const shown = new Set<number>();
  for (const row of rows) (tests.every((t) => t.test(row)) ? shown : hidden).add(row);
  return { hidden, shown, filter: { ...filter, columns } };
}

/**
 * The data rows every column but `col` (from 0 in the range) lets through:
 * what the column's drop-down lists.
 */
export function rowsShownByOthers(
  sheet: Sheet,
  filter: AutoFilter,
  col: number,
  ctx: FilterContext,
): number[] {
  const others = { ...filter, columns: filter.columns.filter((column) => column.col !== col) };
  return [...applyAutoFilter(sheet, others, ctx).shown];
}

/**
 * Puts a filter's result on the sheet: rows that fail are hidden as
 * filtered, and rows that pass show, even ones hidden by hand. Recalculate
 * SUBTOTAL and AGGREGATE afterwards (the engine's `rowsHidden`).
 */
export function showFilterResult(
  sheet: Sheet,
  result: Pick<FilterResult, 'hidden' | 'shown'>,
): void {
  sheet.filteredRows ??= new Set();
  for (const row of result.shown) {
    sheet.hiddenRows.delete(row);
    sheet.filteredRows.delete(row);
  }
  for (const row of result.hidden) {
    sheet.hiddenRows.add(row);
    sheet.filteredRows.add(row);
  }
  if (!sheet.filteredRows.size) delete sheet.filteredRows;
}

/**
 * Shows the rows a filter hid, inside `range` or anywhere on the sheet, as
 * Clear and turning a filter off do; rows hidden by hand stay hidden.
 */
export function showFilteredRows(sheet: Sheet, range?: RangeRef): void {
  const { filteredRows } = sheet;
  if (!filteredRows) return;
  for (const row of [...filteredRows]) {
    if (range && (row < range.top || row > range.bottom)) continue;
    filteredRows.delete(row);
    sheet.hiddenRows.delete(row);
  }
  if (!filteredRows.size) delete sheet.filteredRows;
}

/**
 * The filter with column `col` (from 0 in the range) filtered by
 * `criteria`, or not filtered when it is undefined; its button stays.
 */
export function setColumnFilter(
  filter: AutoFilter,
  col: number,
  criteria: FilterCriteria | undefined,
): AutoFilter {
  const existing = filter.columns.find((column) => column.col === col);
  const rest = filter.columns.filter((column) => column.col !== col);
  const column: FilterColumn = { ...existing, col, criteria };
  if (!criteria) delete column.criteria;
  const keep = column.criteria !== undefined || column.hiddenButton === true;
  return {
    ...filter,
    columns: (keep ? [...rest, column] : rest).sort((a, b) => a.col - b.col),
  };
}

/** The filter with every column's criteria and the sort cleared (Data > Clear). */
export function clearFilters(filter: AutoFilter): AutoFilter {
  return {
    range: filter.range,
    columns: filter.columns
      .filter((column) => column.hiddenButton)
      .map(({ col, hiddenButton }) => ({ col, hiddenButton })),
  };
}

/**
 * The filter range grown down over rows typed under it, as Reapply and
 * opening a drop-down do: while the row below holds something in the
 * range's columns, it joins.
 */
export function growFilterRange(sheet: Sheet, range: RangeRef): RangeRef {
  let { bottom } = range;
  const filled = (row: number) => {
    const cells = sheet.cells.get(row);
    if (!cells) return false;
    for (const [col, cell] of cells)
      if (col >= range.left && col <= range.right && cell.value !== null) return true;
    return false;
  };
  while (filled(bottom + 1)) bottom++;
  return bottom === range.bottom ? range : { ...range, bottom };
}

/** Data > Reapply: grows the range over new rows and applies the filter again. */
export function reapplyAutoFilter(
  sheet: Sheet,
  filter: AutoFilter,
  ctx: FilterContext,
): FilterResult {
  const range = growFilterRange(sheet, filter.range);
  return applyAutoFilter(sheet, range === filter.range ? filter : { ...filter, range }, ctx);
}
