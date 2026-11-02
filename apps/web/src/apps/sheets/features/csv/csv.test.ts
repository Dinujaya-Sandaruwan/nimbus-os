import { describe, expect, it } from 'vitest';

import { getCell, getValue, putCell } from '../../shared/model/cells';
import { DEFAULT_STYLE, getStyle, styleId } from '../../shared/model/styles';
import { cellError } from '../../shared/model/values';
import { addSheet, createWorkbook } from '../../shared/model/workbook';

import { readCsv, sheetNameFor, writeCsv } from './index';
import { detectDelimiter, parseRows } from './parse';

describe('parseRows', () => {
  it('reads quoted fields, doubled quotes and every line ending', () => {
    expect(parseRows('a,"b,c","say ""hi"""\r\n"two\nlines",x\ry\n', ',')).toEqual([
      ['a', 'b,c', 'say "hi"'],
      ['two\nlines', 'x'],
      ['y'],
    ]);
    expect(parseRows('a,,\n,b', ',')).toEqual([
      ['a', '', ''],
      ['', 'b'],
    ]);
    expect(parseRows('', ',')).toEqual([]);
  });
});

describe('detectDelimiter', () => {
  it('picks the delimiter splitting lines steadily, ignoring quoted ones', () => {
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(detectDelimiter('a\tb\n"1,5"\t2\n3\t4')).toBe('\t');
    expect(detectDelimiter('name;price\n"Smith, J";1,5\nLee;2,25')).toBe(';');
    expect(detectDelimiter('just text')).toBe(',');
  });
});

describe('readCsv', () => {
  it('reads fields as if typed, in a sheet named after the file', () => {
    const csv =
      '\uFEFFName,Amount,When,Share,Done\r\nAda,"1,234.5",2024-03-01,12%,TRUE\r\n\'007,-5,,#N/A,\r\n';
    const { workbook, recalculate } = readCsv(csv, 'C:\\data\\Q1 [final].csv', {
      today: { year: 2026 },
    });
    const sheet = workbook.sheets[0]!;
    expect(sheet.name).toBe('Q1 _final_');
    expect(workbook.sheets).toHaveLength(1);
    expect(getValue(sheet, 0, 0)).toBe('Name');
    expect(getValue(sheet, 1, 1)).toBe(1234.5);
    expect(getValue(sheet, 1, 2)).toBe(45352);
    expect(getStyle(workbook.styles, getCell(sheet, 1, 2)?.style).numFmt).not.toBe('General');
    expect(getValue(sheet, 1, 3)).toBe(0.12);
    expect(getStyle(workbook.styles, getCell(sheet, 1, 3)?.style).numFmt).toBe('0%');
    expect(getValue(sheet, 1, 4)).toBe(true);
    expect(getValue(sheet, 2, 0)).toBe('007');
    expect(getValue(sheet, 2, 1)).toBe(-5);
    expect(getCell(sheet, 2, 2)).toBeUndefined();
    expect(getValue(sheet, 2, 3)).toBe(cellError('#N/A'));
    expect(recalculate).toBe(false);
  });

  it('keeps formulas for calculating', () => {
    const { workbook, recalculate } = readCsv('1\t2\t=a1 + B1\t=SUM(\n', 'sums.tsv');
    const sheet = workbook.sheets[0]!;
    expect(sheet.name).toBe('sums');
    expect(getCell(sheet, 0, 2)).toEqual({ formula: 'A1+B1', value: null });
    expect(getCell(sheet, 0, 3)).toEqual({ formula: 'SUM(', value: cellError('#NAME?') });
    expect(recalculate).toBe(true);
  });

  it('names the sheet Sheet1 when the file name can’t be one', () => {
    expect(sheetNameFor('.csv')).toBe('Sheet1');
    expect(sheetNameFor("'quoted'.csv")).toBe('quoted');
    expect(sheetNameFor('History.csv')).toBe('Sheet1');
  });
});

describe('writeCsv', () => {
  it('writes the active sheet’s values as their formats show them', () => {
    const workbook = createWorkbook();
    const other = addSheet(workbook, 'Other');
    putCell(other, 0, 0, { value: 'not this' });
    const sheet = workbook.sheets[0]!;
    const money = styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: '#,##0.00' });
    const date = styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: 'yyyy-mm-dd' });
    putCell(sheet, 0, 0, { value: 'Item, with comma' });
    putCell(sheet, 0, 1, { value: 1234.5, style: money });
    putCell(sheet, 0, 2, { value: 45352, style: date });
    putCell(sheet, 1, 0, { value: 'Say "hi"\nthere' });
    putCell(sheet, 1, 1, { formula: 'B1*2', value: 2469 });
    putCell(sheet, 1, 3, { value: true });
    putCell(sheet, 2, 0, { value: cellError('#DIV/0!') });
    putCell(sheet, 5, 6, { value: null, style: money });

    expect(writeCsv(workbook)).toBe(
      '\uFEFF"Item, with comma","1,234.50",2024-03-01,\r\n"Say ""hi""\nthere",2469,,TRUE\r\n#DIV/0!,,,\r\n',
    );
    expect(writeCsv(workbook, { sheetId: other.id, delimiter: '\t', bom: false })).toBe(
      'not this\r\n',
    );
  });

  it('reads back what it wrote', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0]!;
    putCell(sheet, 0, 0, { value: 'a\tb' });
    putCell(sheet, 0, 1, { value: 0.25 });
    putCell(sheet, 1, 2, { value: 'x' });
    const back = readCsv(writeCsv(workbook, { delimiter: '\t' }), 'back.tsv').workbook.sheets[0]!;
    expect([getValue(back, 0, 0), getValue(back, 0, 1), getValue(back, 1, 2)]).toEqual([
      'a\tb',
      0.25,
      'x',
    ]);
    expect(writeCsv(createWorkbook())).toBe('\uFEFF');
  });
});
