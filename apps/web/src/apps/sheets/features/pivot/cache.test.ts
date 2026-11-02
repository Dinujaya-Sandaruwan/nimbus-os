import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { patchStyle } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';
import { createWorkbook, type Workbook } from '../../shared/model/workbook';
import {
  buildCache,
  cacheFromWorkbook,
  currentRegion,
  fieldNames,
  INVALID_FIELD_NAME,
  nextPivotName,
  PivotSourceError,
  sourceText,
} from './cache';

function workbookWith(rows: CellValue[][], at = { row: 0, col: 0 }): Workbook {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  rows.forEach((line, r) =>
    line.forEach((value, c) => {
      if (value !== null) putCell(sheet, at.row + r, at.col + c, { value });
    }),
  );
  return workbook;
}

describe('pivot cache', () => {
  it('names fields from the header row, numbering repeats as Excel does', () => {
    expect(fieldNames(['Sales', 'sales', 'Sales', 2024, true])).toEqual([
      'Sales',
      'sales2',
      'Sales3',
      '2024',
      'TRUE',
    ]);
  });

  it('refuses a header with a blank name', () => {
    const range = { top: 0, left: 0, bottom: 1, right: 1 };
    const build = () =>
      buildCache(1, { type: 'range', sheet: 'Sheet1', range }, [
        ['A', null],
        [1, 2],
      ]);
    expect(build).toThrow(PivotSourceError);
    expect(build).toThrow(INVALID_FIELD_NAME);
  });

  it('reads records and number formats from the sheet', () => {
    const workbook = workbookWith([
      ['Region', 'Date', 'Sales'],
      ['East', 45000, 10],
      ['West', 45001, 20],
    ]);
    const sheet = workbook.sheets[0]!;
    sheet.cells.get(1)!.get(1)!.style = patchStyle(workbook.styles, undefined, {
      numFmt: 'm/d/yyyy',
    });
    const range = { top: 0, left: 0, bottom: 2, right: 2 };
    const cache = cacheFromWorkbook(workbook, 1, { type: 'range', sheet: 'Sheet1', range });
    expect(cache.fields).toEqual([
      { name: 'Region' },
      { name: 'Date', numFmt: 'm/d/yyyy' },
      { name: 'Sales' },
    ]);
    expect(cache.records).toEqual([
      ['East', 45000, 10],
      ['West', 45001, 20],
    ]);
  });

  it('stops a whole-column source at its last filled row', () => {
    const workbook = workbookWith([['A'], [1], [2]]);
    const range = { top: 0, left: 0, bottom: 1048575, right: 0 };
    const cache = cacheFromWorkbook(workbook, 1, { type: 'range', sheet: 'sheet1', range });
    expect(cache.records).toEqual([[1], [2]]);
  });

  it('reads a table through the resolver, and fails for a missing one', () => {
    const workbook = workbookWith([['A'], [1]]);
    const resolve = (name: string) =>
      name === 'Table1'
        ? { sheetId: 1, range: { top: 0, left: 0, bottom: 1, right: 0 } }
        : undefined;
    expect(
      cacheFromWorkbook(workbook, 1, { type: 'table', name: 'Table1' }, resolve).records,
    ).toEqual([[1]]);
    expect(() => cacheFromWorkbook(workbook, 1, { type: 'table', name: 'Nope' }, resolve)).toThrow(
      PivotSourceError,
    );
  });

  it('finds the current region through diagonal neighbours', () => {
    const workbook = workbookWith(
      [
        ['A', 'B', null],
        [1, 2, null],
        [null, null, 3],
      ],
      { row: 2, col: 1 },
    );
    const sheet = workbook.sheets[0]!;
    expect(currentRegion(sheet, 3, 2)).toEqual({ top: 2, left: 1, bottom: 4, right: 3 });
    expect(currentRegion(sheet, 10, 10)).toBeUndefined();
    expect(currentRegion(sheet, 5, 4)).toEqual({ top: 2, left: 1, bottom: 5, right: 4 });
  });

  it('names sources and PivotTables as Excel does', () => {
    const range = { top: 0, left: 0, bottom: 19, right: 3 };
    expect(sourceText({ type: 'range', sheet: 'Sheet1', range })).toBe('Sheet1!$A$1:$D$20');
    expect(sourceText({ type: 'range', sheet: 'My Data', range })).toBe("'My Data'!$A$1:$D$20");
    const workbook = createWorkbook();
    expect(nextPivotName(workbook)).toBe('PivotTable1');
    workbook.sheets[0]!.pivotTables = [
      { name: 'PivotTable1' } as never,
      { name: 'pivottable2' } as never,
    ];
    expect(nextPivotName(workbook)).toBe('PivotTable3');
  });
});
