import { putCell } from '../../shared/model/cells';
import { DEFAULT_STYLE, styleId } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';
import { createWorkbook, type Workbook } from '../../shared/model/workbook';
import type { Sheet } from '../../shared/model/sheet';

/** A date serial, for test grids: stored as a number with a date format. */
export interface TestDate {
  date: number;
}

/**
 * A workbook whose first sheet holds `rows` from A1 (or `at`), for tests.
 * Undefined leaves a cell empty.
 */
export function testSheet(
  rows: (CellValue | TestDate | undefined)[][],
  at = { row: 0, col: 0 },
): { workbook: Workbook; sheet: Sheet } {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('no sheet');
  const dateStyle = styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: 'm/d/yyyy' });
  rows.forEach((cells, r) =>
    cells.forEach((value, c) => {
      if (value === undefined) return;
      if (value !== null && typeof value === 'object' && 'date' in value)
        putCell(sheet, at.row + r, at.col + c, { value: value.date, style: dateStyle });
      else putCell(sheet, at.row + r, at.col + c, { value });
    }),
  );
  return { workbook, sheet };
}
