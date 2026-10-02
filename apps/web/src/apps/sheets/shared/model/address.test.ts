import { describe, expect, it } from 'vitest';

import {
  boundingRange,
  cellName,
  columnIndex,
  columnName,
  forEachInRange,
  formatA1,
  formatSheetA1,
  intersect,
  MAX_COLS,
  MAX_ROWS,
  parseA1,
  parseSheetA1,
  rangeContains,
  rangeToA1,
  sheetNeedsQuotes,
  sheetPrefix,
} from './address';

describe('column letters', () => {
  it('spells columns as Excel does', () => {
    expect(columnName(0)).toBe('A');
    expect(columnName(25)).toBe('Z');
    expect(columnName(26)).toBe('AA');
    expect(columnName(701)).toBe('ZZ');
    expect(columnName(702)).toBe('AAA');
    expect(columnName(MAX_COLS - 1)).toBe('XFD');
  });

  it('reads letters back, in any case, up to XFD', () => {
    for (const col of [0, 25, 26, 51, 700, 701, 702, 16383])
      expect(columnIndex(columnName(col))).toBe(col);
    expect(columnIndex('xfd')).toBe(16383);
    expect(columnIndex('XFE')).toBe(-1);
    expect(columnIndex('AAAA')).toBe(-1);
    expect(columnIndex('A1')).toBe(-1);
  });

  it('names cells', () => {
    expect(cellName(0, 0)).toBe('A1');
    expect(cellName(MAX_ROWS - 1, MAX_COLS - 1)).toBe('XFD1048576');
  });
});

describe('A1 references', () => {
  it('reads cells with their $ flags', () => {
    expect(parseA1('B3')).toMatchObject({
      kind: 'cell',
      top: 2,
      left: 1,
      topAbs: false,
      leftAbs: false,
    });
    expect(parseA1('$B3')).toMatchObject({ leftAbs: true, topAbs: false });
    expect(parseA1('B$3')).toMatchObject({ leftAbs: false, topAbs: true });
    expect(parseA1('$b$3')).toMatchObject({ top: 2, left: 1, leftAbs: true, topAbs: true });
  });

  it('rejects cells off the sheet', () => {
    expect(parseA1('A0')).toBeUndefined();
    expect(parseA1('A1048577')).toBeUndefined();
    expect(parseA1('XFE1')).toBeUndefined();
    expect(parseA1('A')).toBeUndefined();
    expect(parseA1('1')).toBeUndefined();
    expect(parseA1('A1:B')).toBeUndefined();
  });

  it('reads areas, putting corners in order', () => {
    expect(parseA1('A1:C3')).toMatchObject({ kind: 'area', top: 0, left: 0, bottom: 2, right: 2 });
    const flipped = parseA1('$C3:A$1')!;
    expect(flipped).toMatchObject({ top: 0, left: 0, bottom: 2, right: 2 });
    expect(flipped).toMatchObject({
      topAbs: true,
      bottomAbs: false,
      leftAbs: false,
      rightAbs: true,
    });
  });

  it('reads whole columns and rows', () => {
    expect(parseA1('A:C')).toMatchObject({
      kind: 'cols',
      top: 0,
      bottom: MAX_ROWS - 1,
      left: 0,
      right: 2,
    });
    expect(parseA1('$3:5')).toMatchObject({
      kind: 'rows',
      top: 2,
      bottom: 4,
      left: 0,
      right: MAX_COLS - 1,
      topAbs: true,
    });
  });

  it('spells references back as they were', () => {
    for (const text of [
      'A1',
      '$A$1',
      'B$2',
      'A1:$C$3',
      'A:C',
      '$A:$A',
      '3:5',
      '$1:$1048576',
      'XFD1048576',
    ])
      expect(formatA1(parseA1(text)!)).toBe(text);
    expect(formatA1(parseA1('c3:a1')!)).toBe('A1:C3');
  });

  it('spells plain ranges', () => {
    expect(rangeToA1({ top: 0, left: 0, bottom: 0, right: 0 })).toBe('A1');
    expect(rangeToA1({ top: 0, left: 0, bottom: 4, right: 1 }, true)).toBe('$A$1:$B$5');
    expect(rangeToA1({ top: 0, left: 2, bottom: MAX_ROWS - 1, right: 2 })).toBe('C:C');
    expect(rangeToA1({ top: 4, left: 0, bottom: 4, right: MAX_COLS - 1 })).toBe('5:5');
  });
});

describe('sheet-qualified references', () => {
  it('quotes sheet names only when Excel would', () => {
    expect(sheetNeedsQuotes('Sheet1')).toBe(false);
    expect(sheetNeedsQuotes('Data_2026.v2')).toBe(false);
    expect(sheetNeedsQuotes('My Sheet')).toBe(true);
    expect(sheetNeedsQuotes('2026')).toBe(true);
    expect(sheetNeedsQuotes('A1')).toBe(true);
    expect(sheetNeedsQuotes('R1C1')).toBe(true);
    expect(sheetNeedsQuotes('Q&A')).toBe(true);
    expect(sheetPrefix("It's")).toBe("'It''s'!");
    expect(sheetPrefix('Sheet1', 'Sheet3')).toBe('Sheet1:Sheet3!');
    expect(sheetPrefix('Jan', 'Mar 2')).toBe("'Jan:Mar 2'!");
  });

  it('reads sheet prefixes, quoted and not', () => {
    expect(parseSheetA1('Sheet1!A1')).toMatchObject({ sheet: 'Sheet1', ref: { top: 0, left: 0 } });
    expect(parseSheetA1("'My Sheet'!A1:B2")).toMatchObject({
      sheet: 'My Sheet',
      ref: { bottom: 1, right: 1 },
    });
    expect(parseSheetA1("'It''s'!C:C")).toMatchObject({ sheet: "It's", ref: { kind: 'cols' } });
    expect(parseSheetA1('Sheet1:Sheet3!B2')).toMatchObject({ sheet: 'Sheet1', sheetEnd: 'Sheet3' });
    expect(parseSheetA1('A1')).toEqual({ ref: parseA1('A1') });
    expect(parseSheetA1('My Sheet!A1')).toBeUndefined();
    expect(parseSheetA1("'Bad'Quote'!A1")).toBeUndefined();
  });

  it('spells them back', () => {
    for (const text of ["'My Sheet'!$A$1", 'Sheet2!B:C', "'It''s'!1:1", 'Jan:Mar!A1'])
      expect(formatSheetA1(parseSheetA1(text)!)).toBe(text);
  });
});

describe('range helpers', () => {
  const a = { top: 0, left: 0, bottom: 4, right: 4 };
  const b = { top: 3, left: 2, bottom: 8, right: 6 };

  it('intersects and bounds ranges', () => {
    expect(intersect(a, b)).toEqual({ top: 3, left: 2, bottom: 4, right: 4 });
    expect(intersect(a, { top: 5, left: 0, bottom: 5, right: 0 })).toBeUndefined();
    expect(boundingRange(a, b)).toEqual({ top: 0, left: 0, bottom: 8, right: 6 });
    expect(rangeContains(a, 4, 4)).toBe(true);
    expect(rangeContains(a, 5, 4)).toBe(false);
  });

  it('visits cells row by row and can stop early', () => {
    const seen: string[] = [];
    forEachInRange({ top: 0, left: 0, bottom: 1, right: 1 }, (r, c) => {
      seen.push(cellName(r, c));
      return seen.length < 3;
    });
    expect(seen).toEqual(['A1', 'B1', 'A2']);
  });
});
