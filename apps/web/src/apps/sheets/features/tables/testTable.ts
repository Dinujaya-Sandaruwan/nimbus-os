import { putCell } from '../../shared/model/cells';
import { createAutoFilter } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import { DEFAULT_TABLE_STYLE, type Table } from '../../shared/model/table';
import type { CellValue } from '../../shared/model/values';
import { createWorkbook, type Workbook } from '../../shared/model/workbook';

import { filterRange } from './edits';
import { headerText } from './names';

/**
 * For tests: a workbook whose first sheet holds `rows` from A1 under a
 * table named Sales over them, the first row its headers.
 */
export function salesTable(rows: CellValue[][]): {
  workbook: Workbook;
  sheet: Sheet;
  table: Table;
} {
  const workbook = createWorkbook();
  const [sheet] = workbook.sheets;
  if (!sheet) throw new Error('A new workbook has a sheet');
  rows.forEach((values, row) =>
    values.forEach((value, col) => {
      if (value !== null) putCell(sheet, row, col, { value });
    }),
  );
  const headers = rows[0] ?? [];
  const table: Table = {
    id: 1,
    name: 'Sales',
    range: { top: 0, left: 0, bottom: rows.length - 1, right: headers.length - 1 },
    headerRow: true,
    totalsRow: false,
    columns: headers.map((name, i) => ({ id: i + 1, name: headerText(name) })),
    style: { ...DEFAULT_TABLE_STYLE },
  };
  table.autoFilter = createAutoFilter(filterRange(table));
  sheet.tables = [table];
  return { workbook, sheet, table };
}
