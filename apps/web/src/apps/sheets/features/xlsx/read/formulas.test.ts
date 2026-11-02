import { describe, expect, it } from 'vitest';

import { getCell, getValue } from '../../../shared/model/cells';
import { excelPackage, worksheet } from '../testPackage';

import { readXlsx } from '../index';

const sheetOf = async (body: string) =>
  (await readXlsx(excelPackage({ S: worksheet(`<sheetData>${body}</sheetData>`) }))).workbook
    .sheets[0]!;

describe('readXlsx: shared and array formulas', () => {
  it('gives each cell of a shared formula its own references, as Excel writes them', async () => {
    const sheet = await sheetOf(`
      <row r="1"><c r="C1"><f t="shared" ref="C1:D3" si="0">A1+$B$1*B1</f><v>1</v></c><c r="D1"><f t="shared" si="0"/><v>2</v></c></row>
      <row r="2"><c r="C2"><f t="shared" si="0"/><v>3</v></c></row>
      <row r="3"><c r="D3"><f t="shared" si="0"/><v>4</v></c></row>`);
    expect(getCell(sheet, 0, 2)).toEqual({ formula: 'A1+$B$1*B1', value: 1 });
    expect(getCell(sheet, 0, 3)).toEqual({ formula: 'B1+$B$1*C1', value: 2 });
    expect(getCell(sheet, 1, 2)?.formula).toBe('A2+$B$1*B2');
    expect(getCell(sheet, 2, 3)?.formula).toBe('B3+$B$1*C3');
  });

  it('reads LibreOffice’s shared formulas, several groups and prefixed functions', async () => {
    const sheet = await sheetOf(`
      <row r="1"><c r="A1" t="n"><f t="shared" si="1" ref="A1:A2">SUM(B1:B2)</f><v>0</v></c><c r="B1"><f t="shared" si="2" ref="B1:B2">_xlfn.CONCAT(C1,"x")</f><v>0</v></c></row>
      <row r="2"><c r="A2" t="n"><f t="shared" si="1"/><v>0</v></c><c r="B2"><f t="shared" si="2"/><v>0</v></c></row>`);
    expect(getCell(sheet, 1, 0)?.formula).toBe('SUM(B2:B3)');
    expect(getCell(sheet, 1, 1)?.formula).toBe('CONCAT(C2,"x")');
  });

  it('shares a formula whose first cell comes later in the file', async () => {
    const sheet = await sheetOf(`
      <row r="1"><c r="B1"><f t="shared" si="0"/><v>5</v></c><c r="A1"><f t="shared" si="0" ref="A1:B1">C1*2</f><v>4</v></c></row>
      <row r="2"><c r="A2"><f t="shared" si="9"/><v>7</v></c></row>`);
    expect(getCell(sheet, 0, 1)).toEqual({ formula: 'D1*2', value: 5 });
    // A cell naming a group that never appears keeps its value.
    expect(getCell(sheet, 1, 0)).toEqual({ value: 7 });
  });

  it('turns references shifted off the sheet into #REF!', async () => {
    const sheet = await sheetOf(`
      <row r="2"><c r="B2"><f t="shared" si="0" ref="B2:A2">A1</f><v>0</v></c></row>
      <row r="3"><c r="A3"><f t="shared" si="0"/><v>0</v></c></row>`);
    expect(getCell(sheet, 2, 0)?.formula).toBe('#REF!');
  });

  it('reads a dynamic array formula as a spill holding its saved values', async () => {
    const sheet = await sheetOf(`
      <row r="1"><c r="A1" cm="1"><f t="array" ref="A1:B2">_xlfn._xlws.SORT(D1:E2)</f><v>1</v></c><c r="B1"><v>2</v></c></row>
      <row r="2"><c r="A2"><v>3</v></c></row>`);
    expect(getCell(sheet, 0, 0)).toEqual({
      formula: 'SORT(D1:E2)',
      value: 1,
      spill: { rows: 2, cols: 2 },
    });
    expect(getCell(sheet, 0, 1)).toEqual({ value: 2, spillFrom: { row: 0, col: 0 } });
    expect(getCell(sheet, 1, 0)).toEqual({ value: 3, spillFrom: { row: 0, col: 0 } });
    expect(getCell(sheet, 1, 1)).toEqual({ value: null, spillFrom: { row: 0, col: 0 } });
  });

  it('reads one-cell array formulas, old and new, as ordinary formulas', async () => {
    const sheet = await sheetOf(`
      <row r="1"><c r="A1"><f t="array" ref="A1">SUM(B1:B3*C1:C3)</f><v>9</v></c><c r="B1" cm="1"><f t="array" ref="B1">_xlfn.UNIQUE(C1:C3)</f><v>1</v></c></row>`);
    expect(getCell(sheet, 0, 0)).toEqual({ formula: 'SUM(B1:B3*C1:C3)', value: 9 });
    expect(getCell(sheet, 0, 1)).toEqual({ formula: 'UNIQUE(C1:C3)', value: 1 });
    expect(getValue(sheet, 0, 2)).toBeNull();
  });
});
