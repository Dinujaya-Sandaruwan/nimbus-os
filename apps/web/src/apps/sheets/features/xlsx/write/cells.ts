import { cellName, type RangeRef } from '../../../shared/model/address';
import { rowCells, type Cell } from '../../../shared/model/cells';
import { pxToPoints, type Sheet } from '../../../shared/model/sheet';
import { tableAt } from '../../../shared/model/table';
import { isCellError } from '../../../shared/model/values';
import { el, encodeXString, text, type AttrValue, type Markup } from '../../../shared/ooxml/xml';

import type { FileFormula } from './formulas';
import type { SharedStrings } from './strings';

/** What writing a sheet's cells needs from the rest of the workbook. */
export interface CellWriteContext {
  strings: SharedStrings;
  xfOf: (styleId: number | undefined) => number;
  /** Set when a formula is written without a value, so Excel should calculate on opening. */
  stale: boolean;
  /** A formula as the file stores it (see `formulaToFile`), in the table named `table` if any. */
  formula: (formula: string, table?: string) => FileFormula;
  /** Set when a cell is written as a dynamic array, which needs xl/metadata.xml. */
  dynamicArrays: boolean;
}

/** A range as `sqref` and `ref` attributes spell it: `A1`, or `A1:C3`. */
export function refOf(range: RangeRef): string {
  const start = cellName(range.top, range.left);
  return range.top === range.bottom && range.left === range.right
    ? start
    : `${start}:${cellName(range.bottom, range.right)}`;
}

function cellXml(sheet: Sheet, row: number, col: number, cell: Cell, ctx: CellWriteContext) {
  // A cell element without `s` is Normal in Excel, not its row's or column's style.
  const style = cell.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
  const attrs: Record<string, AttrValue> = {
    r: cellName(row, col),
    s: ctx.xfOf(style) || undefined,
    t: undefined,
    cm: undefined,
  };
  let { value } = cell;
  let formula: Markup | null = null;
  const file = cell.formula
    ? ctx.formula(cell.formula, tableAt(sheet.tables, row, col)?.name)
    : undefined;
  if (cell.formula && file && !file.ok && isCellError(value) && value.error === '#NAME?')
    // Excel refuses a file with a formula it can't read: keep what was typed as text.
    value = `=${cell.formula}`;
  else if (file && (cell.spill || file.dynamic)) {
    // Excel 365's spills are array formulas over the spill range, marked
    // dynamic by cell metadata 1 (`cm`); older Excels show them as
    // Ctrl+Shift+Enter arrays.
    const { rows = 1, cols = 1 } = cell.spill ?? {};
    const ref = refOf({ top: row, left: col, bottom: row + rows - 1, right: col + cols - 1 });
    attrs.cm = 1;
    ctx.dynamicArrays = true;
    formula = el('f', { t: 'array', ref }, text(file.text));
  } else if (file) formula = el('f', {}, text(file.text));
  let v: string | null = null;
  if (typeof value === 'number') {
    if (Number.isFinite(value)) v = String(value);
    else [attrs.t, v] = ['e', '#NUM!'];
  } else if (typeof value === 'string') {
    if (formula) [attrs.t, v] = ['str', encodeXString(value)];
    else [attrs.t, v] = ['s', String(ctx.strings.indexOf(value))];
  } else if (typeof value === 'boolean') [attrs.t, v] = ['b', value ? '1' : '0'];
  else if (isCellError(value)) [attrs.t, v] = ['e', value.error];
  if (formula && v === null) ctx.stale = true;
  return el('c', attrs, formula, v !== null && el('v', {}, text(v)));
}

/** Every row with cells, or a height, hidden state or style of its own. */
function rowsToWrite(sheet: Sheet): number[] {
  const rows = new Set<number>(sheet.cells.keys());
  for (const row of sheet.rowHeights.keys()) rows.add(row);
  for (const row of sheet.hiddenRows) rows.add(row);
  for (const row of sheet.rowStyles.keys()) rows.add(row);
  for (const row of sheet.outline?.rows.keys() ?? []) rows.add(row);
  for (const row of sheet.outline?.collapsedRows ?? []) rows.add(row);
  return [...rows].sort((a, b) => a - b);
}

/** `<sheetData>`: rows in order, each with its cells in order. */
export function sheetDataXml(sheet: Sheet, ctx: CellWriteContext): Markup {
  return el(
    'sheetData',
    {},
    rowsToWrite(sheet).map((row) => {
      const height = sheet.rowHeights.get(row);
      const style = ctx.xfOf(sheet.rowStyles.get(row));
      return el(
        'row',
        {
          r: row + 1,
          s: style || undefined,
          customFormat: style ? 1 : undefined,
          ht: height === undefined ? undefined : pxToPoints(height),
          customHeight: height === undefined ? undefined : 1,
          hidden: sheet.hiddenRows.has(row) ? 1 : undefined,
          outlineLevel: sheet.outline?.rows.get(row),
          collapsed: sheet.outline?.collapsedRows.has(row) ? 1 : undefined,
        },
        rowCells(sheet, row).map(([col, cell]) => cellXml(sheet, row, col, cell, ctx)),
      );
    }),
  );
}
