import { MAX_COLS, MAX_ROWS, rangesOverlap, type RangeRef } from '../../shared/model/address';
import { forEachCellIn, getCell, hasContent } from '../../shared/model/cells';
import { createAutoFilter } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import { DEFAULT_TABLE_STYLE, type Table, type TableStyleOptions } from '../../shared/model/table';
import type { Workbook } from '../../shared/model/workbook';

import { filterRange, type CellShift, type CellWrite } from './edits';
import { allTables, headerText, uniqueHeaders, uniqueTableName } from './names';

/**
 * The current region around a cell, as Ctrl+T and Ctrl+A find it: the
 * block of filled cells bounded by blank rows and columns (or the sheet's
 * edges). Just the cell when nothing touches it.
 */
export function currentRegion(sheet: Sheet, row: number, col: number): RangeRef {
  const anyIn = (top: number, left: number, bottom: number, right: number) => {
    const hit = { found: false };
    forEachCellIn(sheet, { top, left, bottom, right }, (cell) => {
      hit.found = hasContent(cell);
      return !hit.found;
    });
    return hit.found;
  };
  const box = { top: row, left: col, bottom: row, right: col };
  for (let grew = true; grew;) {
    grew = false;
    const { top, left, bottom, right } = box;
    const l = Math.max(0, left - 1);
    const r = Math.min(MAX_COLS - 1, right + 1);
    if (top > 0 && anyIn(top - 1, l, top - 1, r)) [box.top, grew] = [top - 1, true];
    if (bottom < MAX_ROWS - 1 && anyIn(bottom + 1, l, bottom + 1, r))
      [box.bottom, grew] = [bottom + 1, true];
    const t = Math.max(0, box.top);
    if (left > 0 && anyIn(t, left - 1, box.bottom, left - 1)) [box.left, grew] = [left - 1, true];
    if (right < MAX_COLS - 1 && anyIn(t, right + 1, box.bottom, right + 1))
      [box.right, grew] = [right + 1, true];
  }
  return box;
}

/** What Create Table does: the table, and the cell edits that go with it. */
export interface CreateTablePlan {
  table: Table;
  /**
   * With "My table has headers" off, the cells to shift down first to make
   * room for the header row Excel inserts above the data.
   */
  shift?: CellShift;
  /** Header cells to write (after the shift): ColumnN for blanks, text for numbers, repeats renamed. */
  cells: CellWrite[];
}

/** Whether the first row of `range` looks like headers: text over a row that isn't all text. */
export function guessHeaders(sheet: Sheet, range: RangeRef): boolean {
  if (range.bottom === range.top) return false;
  let headerText = 0;
  let dataText = 0;
  for (let col = range.left; col <= range.right; col++) {
    const head = getCell(sheet, range.top, col)?.value ?? null;
    const below = getCell(sheet, range.top + 1, col)?.value ?? null;
    if (typeof head === 'string') headerText++;
    if (typeof below === 'string') dataText++;
  }
  const cols = range.right - range.left + 1;
  return headerText === cols && dataText < cols;
}

/**
 * Plans Insert > Table (Ctrl+T) or Format as Table over `range` of
 * `sheet`, or says why Excel would refuse. The new table gets the first
 * free TableN name, filter buttons and `style`.
 */
export function planCreateTable(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  hasHeaders: boolean,
  style: TableStyleOptions = DEFAULT_TABLE_STYLE,
): CreateTablePlan | { error: string } {
  if ((sheet.tables ?? []).some((table) => rangesOverlap(table.range, range)))
    return { error: "A table can't overlap another table." };
  const hit = { spill: false };
  forEachCellIn(sheet, range, (cell) => {
    hit.spill = cell.spill !== undefined || cell.spillFrom !== undefined;
    return !hit.spill;
  });
  if (hit.spill) return { error: "Spill ranges aren't supported in tables." };
  if (!hasHeaders && range.bottom >= MAX_ROWS - 1)
    return { error: "Microsoft Excel can't insert a header row at the end of the sheet." };

  const width = range.right - range.left + 1;
  const tableRange = hasHeaders ? { ...range } : { ...range, bottom: range.bottom + 1 };
  const texts = Array.from({ length: width }, (_, i) =>
    hasHeaders ? headerText(getCell(sheet, range.top, range.left + i)?.value ?? null) : '',
  );
  const names = uniqueHeaders(texts);
  const cells: CellWrite[] = [];
  names.forEach((name, i) => {
    const col = range.left + i;
    const value = hasHeaders ? (getCell(sheet, range.top, col)?.value ?? null) : null;
    const formula = hasHeaders ? getCell(sheet, range.top, col)?.formula : undefined;
    if (value !== name || formula !== undefined) cells.push({ row: range.top, col, input: name });
  });

  const id = Math.max(0, ...allTables(workbook).map((table) => table.id)) + 1;
  const table: Table = {
    id,
    name: uniqueTableName(workbook),
    range: tableRange,
    headerRow: true,
    totalsRow: false,
    columns: names.map((name, i) => ({ id: i + 1, name })),
    style: { ...style },
  };
  table.autoFilter = createAutoFilter(filterRange(table));
  return hasHeaders
    ? { table, cells }
    : { table, cells, shift: { row: range.top, left: range.left, right: range.right, count: 1 } };
}
