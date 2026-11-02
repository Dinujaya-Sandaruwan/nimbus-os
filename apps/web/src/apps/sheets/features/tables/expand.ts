import { rangesOverlap, type RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import type { Table } from '../../shared/model/table';
import type { CellValue } from '../../shared/model/values';

import { calculatedCells } from './calculated';
import { withRange, type CellWrite } from './edits';
import { editedHeader, headerText, newColumnName } from './names';
import type { TableEdit } from './totals';

function blocked(sheet: Sheet, table: Table, range: RangeRef): boolean {
  return (sheet.tables ?? []).some((other) => other !== table && rangesOverlap(other.range, range));
}

/**
 * Excel's AutoExpansion after `value` is typed at (`row`, `col`): typed
 * just below a table without a total row, the table takes the row and its
 * calculated columns fill it; typed just right of the header row or
 * data, it takes the column, named by the typed header or ColumnN.
 * Undefined when no table grows. `value` is the typed constant, or
 * undefined for a formula.
 */
export function planAutoExpand(
  sheet: Sheet,
  row: number,
  col: number,
  value?: CellValue,
): TableEdit | undefined {
  for (const table of sheet.tables ?? []) {
    const { range } = table;
    if (row === range.bottom + 1 && col >= range.left && col <= range.right) {
      if (table.totalsRow) continue;
      const grown = { ...range, bottom: row };
      if (blocked(sheet, table, { ...grown, top: row })) continue;
      const next = withRange(table, grown);
      const cells = calculatedCells(next, row, row).filter((cell) => cell.col !== col);
      return { table: next, cells };
    }
    const lastRow = range.bottom - (table.totalsRow ? 1 : 0);
    if (col === range.right + 1 && row >= range.top && row <= lastRow) {
      const grown = { ...range, right: col };
      if (blocked(sheet, table, { ...grown, left: col })) continue;
      return addColumn(table, grown, row, value);
    }
  }
  return undefined;
}

function addColumn(table: Table, grown: RangeRef, row: number, value?: CellValue): TableEdit {
  const names = table.columns.map((column) => column.name);
  const typedHeader = table.headerRow && row === grown.top && value !== undefined;
  const index = table.columns.length;
  const id = Math.max(0, ...table.columns.map((column) => column.id)) + 1;
  const name = typedHeader
    ? editedHeader(
        { ...table, columns: [...table.columns, { id, name: '' }] },
        index,
        headerText(value),
      )
    : newColumnName(names);
  const next = withRange({ ...table, columns: [...table.columns, { id, name }] }, grown);
  const cells: CellWrite[] = [];
  if (table.headerRow && (!typedHeader || name !== value))
    cells.push({ row: grown.top, col: grown.right, input: name });
  return { table: next, cells };
}
