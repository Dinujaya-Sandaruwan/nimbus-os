import { dateToSerial } from '../../shared/format/dates';
import { putCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { DEFAULT_STYLE, styleId, type CellStyle } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';
import { addSheet, createWorkbook, type Workbook } from '../../shared/model/workbook';

import { filterContext, type FilterContext } from './cellLook';

/** A serial date in the 1900 system, for tests. */
export function serial(year: number, month: number, day: number): number {
  const value = dateToSerial(year, month, day);
  if (value === undefined) throw new Error('Not a date');
  return value;
}

/** Friday 2 October 2026. */
export const TODAY = serial(2026, 10, 2);

export interface TestBook {
  workbook: Workbook;
  sheet: Sheet;
  ctx: FilterContext;
  /** Gives cell (row, col) a style built on Normal. */
  style: (row: number, col: number, patch: Partial<CellStyle>) => void;
}

/** A workbook whose first sheet holds `rows` from A1 (null leaves a cell empty). */
export function testBook(rows: CellValue[][] = []): TestBook {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0] ?? addSheet(workbook);
  rows.forEach((values, row) =>
    values.forEach((value, col) => {
      if (value !== null) putCell(sheet, row, col, { value });
    }),
  );
  const style = (row: number, col: number, patch: Partial<CellStyle>) => {
    const value = sheet.cells.get(row)?.get(col)?.value ?? null;
    putCell(sheet, row, col, {
      value,
      style: styleId(workbook.styles, { ...DEFAULT_STYLE, ...patch }),
    });
  };
  return { workbook, sheet, ctx: filterContext(workbook, TODAY), style };
}
