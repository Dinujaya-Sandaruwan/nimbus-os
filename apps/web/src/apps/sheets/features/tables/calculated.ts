import { translateFormula } from '../../shared/engine/translate';
import { getCell, hasContent } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { tableDataRange, type Table } from '../../shared/model/table';

import type { CellWrite } from './edits';
import type { TableEdit } from './totals';

/** `formula` (no `=`), written in data row `from`, as it reads in row `to`. */
export function formulaForRow(formula: string, from: number, to: number): string {
  return translateFormula(formula, to - from, 0);
}

/**
 * A formula typed into a table's data cell, as Excel's AutoCorrect fills
 * it: when the column's other data cells are empty or all hold its
 * calculated formula, the formula fills the column and becomes its
 * calculated formula (kept as written in the first data row), so new rows
 * take it. Otherwise only the typed cell changes. Undefined when the cell
 * isn't in the table's data.
 */
export function planCalculatedColumn(
  sheet: Sheet,
  table: Table,
  row: number,
  col: number,
  formula: string,
): TableEdit | undefined {
  const data = tableDataRange(table);
  if (!data || row < data.top || row > data.bottom || col < data.left || col > data.right)
    return undefined;
  const text = formula.replace(/^=/, '');
  const index = col - table.range.left;
  const column = table.columns[index];
  if (!column) return undefined;
  const typed: CellWrite = { row, col, input: { formula: text } };
  for (let r = data.top; r <= data.bottom; r++) {
    if (r === row) continue;
    const cell = getCell(sheet, r, col);
    if (!cell || !hasContent(cell)) continue;
    const same =
      column.formula !== undefined && cell.formula === formulaForRow(column.formula, data.top, r);
    if (!same) return { table, cells: [typed] };
  }
  const first = formulaForRow(text, row, data.top);
  const columns = table.columns.map((c, i) => (i === index ? { ...c, formula: first } : c));
  const cells: CellWrite[] = [];
  for (let r = data.top; r <= data.bottom; r++)
    cells.push({ row: r, col, input: { formula: formulaForRow(first, data.top, r) } });
  return { table: { ...table, columns }, cells };
}

/**
 * The cells new data rows `from` to `to` take: each calculated column's
 * formula, as it reads in each row.
 */
export function calculatedCells(table: Table, from: number, to: number): CellWrite[] {
  const data = tableDataRange(table);
  const top = data?.top ?? table.range.top + (table.headerRow ? 1 : 0);
  const cells: CellWrite[] = [];
  table.columns.forEach((column, i) => {
    if (column.formula === undefined) return;
    for (let row = from; row <= to; row++)
      cells.push({
        row,
        col: table.range.left + i,
        input: { formula: formulaForRow(column.formula, top, row) },
      });
  });
  return cells;
}
