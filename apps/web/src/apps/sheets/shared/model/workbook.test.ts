import { describe, expect, it } from 'vitest';

import {
  charsToPx,
  columnWidth,
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  isValidSheetName,
  mergeAt,
  pointsToPx,
  pxToChars,
  pxToPoints,
  rowHeight,
} from './sheet';
import {
  addSheet,
  createWorkbook,
  findName,
  isValidName,
  nextSheetName,
  sheetById,
  sheetByName,
} from './workbook';

describe('workbook', () => {
  it('starts with Sheet1 and Excel’s calculation defaults', () => {
    const book = createWorkbook();
    expect(book.sheets.map((s) => s.name)).toEqual(['Sheet1']);
    expect(book.calc).toEqual({
      mode: 'auto',
      iterate: false,
      maxIterations: 100,
      maxChange: 0.001,
    });
    expect(book.date1904).toBe(false);
    expect(book.styles.styles).toHaveLength(1);
  });

  it('adds sheets with stable ids and the next free name', () => {
    const book = createWorkbook();
    const two = addSheet(book);
    const first = addSheet(book, 'Data', 0);
    expect(book.sheets.map((s) => s.name)).toEqual(['Data', 'Sheet1', 'Sheet2']);
    expect(new Set([1, two.id, first.id]).size).toBe(3);
    expect(sheetById(book, two.id)).toBe(two);
    expect(sheetByName(book, 'data')).toBe(first);
    expect(nextSheetName(book)).toBe('Sheet4');
    expect(() => addSheet(book, 'SHEET1')).toThrow();
    expect(() => addSheet(book, 'a/b')).toThrow();
  });

  it('checks sheet names as Excel does', () => {
    expect(isValidSheetName('Q1 2026')).toBe(true);
    for (const bad of ['', 'a:b', 'a[1]', "'quoted", 'x'.repeat(32), 'History'])
      expect(isValidSheetName(bad)).toBe(false);
  });

  it('finds names, preferring a sheet’s own', () => {
    const book = createWorkbook();
    book.names.push({ name: 'Rate', formula: '0.2' }, { name: 'rate', formula: '0.3', scope: 1 });
    expect(findName(book, 'RATE', 1)?.formula).toBe('0.3');
    expect(findName(book, 'Rate', 2)?.formula).toBe('0.2');
    expect(findName(book, 'Other')).toBeUndefined();
  });

  it('checks defined names as Excel does', () => {
    for (const ok of ['Tax', '_x', 'Tax.Rate', 'a1b', 'ABCD1', '\\path', 'Rate?'])
      expect(isValidName(ok)).toBe(true);
    for (const bad of ['A1', 'xfd100', 'R1C1', 'R', 'c', '1abc', 'a b', 'TRUE', ''])
      expect(isValidName(bad)).toBe(false);
  });
});

describe('sheet sizes', () => {
  it('uses Excel’s default column width and row height', () => {
    const sheet = createWorkbook().sheets[0]!;
    expect(DEFAULT_COL_WIDTH).toBe(64);
    expect(DEFAULT_ROW_HEIGHT).toBe(20);
    sheet.colWidths.set(2, 100);
    sheet.hiddenRows.add(4);
    expect(columnWidth(sheet, 0)).toBe(64);
    expect(columnWidth(sheet, 2)).toBe(100);
    expect(rowHeight(sheet, 4)).toBe(0);
    expect(rowHeight(sheet, 3)).toBe(20);
  });

  it('converts widths in characters and heights in points', () => {
    expect(charsToPx(8.43)).toBe(64);
    expect(pxToChars(64)).toBe(8.43);
    expect(pointsToPx(15)).toBe(20);
    expect(pxToPoints(20)).toBe(15);
  });

  it('finds the merged area a cell is in', () => {
    const sheet = createWorkbook().sheets[0]!;
    sheet.merges.push({ top: 1, left: 1, bottom: 2, right: 3 });
    expect(mergeAt(sheet, 2, 3)).toEqual({ top: 1, left: 1, bottom: 2, right: 3 });
    expect(mergeAt(sheet, 0, 0)).toBeUndefined();
  });
});
