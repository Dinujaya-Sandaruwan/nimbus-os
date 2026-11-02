import {
  createPivotTable,
  type PivotCache,
  type PivotDataField,
  type PivotTable,
} from '../../shared/model/pivot';
import { putCell } from '../../shared/model/cells';
import type { CellValue } from '../../shared/model/values';
import { createWorkbook, type Workbook } from '../../shared/model/workbook';
import type { PivotRender } from './render';

/** Region, Product, Month, Sales, Qty: a small source for PivotTable tests. */
export function salesCache(): PivotCache {
  return {
    id: 1,
    source: { type: 'range', sheet: 'Data', range: { top: 0, left: 0, bottom: 5, right: 4 } },
    fields: [
      { name: 'Region' },
      { name: 'Product' },
      { name: 'Month' },
      { name: 'Sales' },
      { name: 'Qty' },
    ],
    records: [
      ['East', 'A', 1, 10, 1],
      ['East', 'B', 2, 20, 2],
      ['West', 'A', 1, 30, 3],
      ['West', 'A', 2, 5, 1],
      ['North', 'B', 3, 40, 4],
    ],
    refreshOnLoad: false,
  };
}

export function sumOf(
  field: number,
  name: string,
  extra: Partial<PivotDataField> = {},
): PivotDataField {
  return { field, name, fn: 'sum', showAs: 'normal', ...extra };
}

/** A PivotTable on the sales cache at A3, with the areas given. */
export function salesTable(areas: Partial<PivotTable> = {}): PivotTable {
  return { ...createPivotTable('PivotTable1', 1, { row: 2, col: 0 }, 5), ...areas };
}

/** The rendered table as rows of values, from the table's (or page area's) top-left. */
export function grid(render: PivotRender, withPages = false): CellValue[][] {
  const top = withPages && render.pageRange ? render.pageRange.top : render.range.top;
  const { left, bottom, right } = render.range;
  const rows: CellValue[][] = [];
  for (let r = top; r <= bottom; r++)
    rows.push(Array.from({ length: right - left + 1 }, () => null));
  for (const cell of render.cells) {
    const line = rows[cell.row - top];
    if (line && cell.col >= left && cell.col <= right) line[cell.col - left] = cell.value;
  }
  return rows;
}

/** A workbook whose first sheet holds `rows` from `at` (A1 by default). */
export function workbookWith(rows: CellValue[][], at = { row: 0, col: 0 }): Workbook {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('no sheet');
  rows.forEach((line, r) =>
    line.forEach((value, c) => {
      if (value !== null) putCell(sheet, at.row + r, at.col + c, { value });
    }),
  );
  return workbook;
}
