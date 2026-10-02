import { describe, expect, it } from 'vitest';

import { getCell, putCell } from '../../../shared/model/cells';
import { cellError } from '../../../shared/model/values';
import { createWorkbook } from '../../../shared/model/workbook';
import { unzipParts } from '../testPackage';

import { readXlsx, writeXlsx } from '../index';
import { formulaToFile } from './formulas';

describe('formulaToFile', () => {
  it('prefixes newer functions as Excel does', () => {
    expect(formulaToFile('=SUM(A1:A3)+XLOOKUP(1,B:B,C:C)').text).toBe(
      'SUM(A1:A3)+_xlfn.XLOOKUP(1,B:B,C:C)',
    );
    expect(formulaToFile('SORT(FILTER(A1:A9,A1:A9>0))').text).toBe(
      '_xlfn._xlws.SORT(_xlfn._xlws.FILTER(A1:A9,A1:A9>0))',
    );
    expect(formulaToFile('STDEV.S(A:A)&CONCAT("a","b")').text).toBe(
      '_xlfn.STDEV.S(A:A)&_xlfn.CONCAT("a","b")',
    );
  });

  it('saves structured references with their table and #This Row spelled out', () => {
    expect(formulaToFile('[@Sales]*[@[Unit Price]]', 'Table1').text).toBe(
      'Table1[[#This Row],[Sales]]*Table1[[#This Row],[Unit Price]]',
    );
    expect(formulaToFile('SUBTOTAL(109,[Sales])+SUM(Other[@])', 'Table1').text).toBe(
      'SUBTOTAL(109,Table1[Sales])+SUM(Other[#This Row])',
    );
    expect(formulaToFile('SUM(Table1[Sales])').text).toBe('SUM(Table1[Sales])');
  });

  it('spells implicit intersection and spill references as functions', () => {
    expect(formulaToFile('@A1:A3+@(B1:B3)*2').text).toBe(
      '_xlfn.SINGLE(A1:A3)+_xlfn.SINGLE(B1:B3)*2',
    );
    expect(formulaToFile('SUM(Data!A1#)')).toEqual({
      text: 'SUM(_xlfn.ANCHORARRAY(Data!A1))',
      ok: true,
      dynamic: true,
    });
  });

  it('prefixes LET and LAMBDA names only where they are in scope', () => {
    expect(formulaToFile('LET(x,2,y,x*3,x+y+Rate)').text).toBe(
      '_xlfn.LET(_xlpm.x,2,_xlpm.y,_xlpm.x*3,_xlpm.x+_xlpm.y+Rate)',
    );
    expect(formulaToFile('MAP(A1:A3,LAMBDA(v,v*2))+v').text).toBe(
      '_xlfn.MAP(A1:A3,_xlfn.LAMBDA(_xlpm.v,_xlpm.v*2))+v',
    );
  });

  it('tells dynamic array formulas apart and keeps ones it can’t read', () => {
    expect(formulaToFile('UNIQUE(A1:A9)').dynamic).toBe(true);
    expect(formulaToFile('A1:A3*2').dynamic).toBe(false);
    expect(formulaToFile('SUM(')).toEqual({ text: 'SUM(', ok: false, dynamic: false });
  });
});

describe('writeXlsx: formulas', () => {
  it('saves spills so Excel spills them, with their values', async () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0]!;
    putCell(sheet, 0, 0, { formula: 'SEQUENCE(3)', value: 1, spill: { rows: 3, cols: 1 } });
    putCell(sheet, 1, 0, { value: 2, spillFrom: { row: 0, col: 0 } });
    putCell(sheet, 2, 0, { value: 3, spillFrom: { row: 0, col: 0 } });
    putCell(sheet, 0, 1, { formula: 'UNIQUE(C1:C2)', value: 'x' });
    putCell(sheet, 0, 2, { formula: 'XLOOKUP(1,A:A,A:A)+@A1:A3', value: 2 });
    putCell(sheet, 0, 3, { formula: 'SUM(', value: cellError('#NAME?') });
    putCell(sheet, 0, 4, { formula: '[1]Other!A1', value: 5 });
    workbook.names = [{ name: 'Pick', formula: 'XLOOKUP(1,Sheet1!$A:$A,Sheet1!$B:$B)' }];

    const parts = unzipParts(writeXlsx(workbook));
    const xml = parts['xl/worksheets/sheet1.xml']!;
    expect(xml).toContain(
      '<c r="A1" cm="1"><f t="array" ref="A1:A3">_xlfn.SEQUENCE(3)</f><v>1</v></c>',
    );
    expect(xml).toContain('<c r="A2"><v>2</v></c>');
    expect(xml).toContain('<c r="B1" t="str" cm="1"><f t="array" ref="B1">_xlfn.UNIQUE(C1:C2)</f>');
    expect(xml).toContain('<f>_xlfn.XLOOKUP(1,A:A,A:A)+_xlfn.SINGLE(A1:A3)</f>');
    expect(xml).toContain('<c r="D1" t="s">');
    expect(xml).toContain('<f>[1]Other!A1</f>');
    expect(parts['xl/workbook.xml']).toContain(
      '<definedName name="Pick">_xlfn.XLOOKUP(1,Sheet1!$A:$A,Sheet1!$B:$B)</definedName>',
    );
    expect(parts['xl/metadata.xml']).toContain(
      '<xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/>',
    );
    expect(parts['[Content_Types].xml']).toContain(
      '<Override PartName="/xl/metadata.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml"/>',
    );
    expect(parts['xl/_rels/workbook.xml.rels']).toContain(
      'relationships/sheetMetadata" Target="metadata.xml"',
    );

    const read = (await readXlsx(writeXlsx(workbook))).workbook;
    const back = read.sheets[0]!;
    expect(getCell(back, 0, 0)).toEqual({
      formula: 'SEQUENCE(3)',
      value: 1,
      spill: { rows: 3, cols: 1 },
    });
    expect(getCell(back, 2, 0)).toEqual({ value: 3, spillFrom: { row: 0, col: 0 } });
    expect(getCell(back, 0, 1)).toEqual({ formula: 'UNIQUE(C1:C2)', value: 'x' });
    expect(getCell(back, 0, 2)?.formula).toBe('XLOOKUP(1,A:A,A:A)+@A1:A3');
    expect(getCell(back, 0, 3)).toEqual({ value: '=SUM(' });
    expect(getCell(back, 0, 4)?.formula).toBe('[1]Other!A1');
    expect(read.names).toEqual(workbook.names);
  });

  it('leaves metadata out of workbooks without dynamic arrays', () => {
    const workbook = createWorkbook();
    putCell(workbook.sheets[0]!, 0, 0, { formula: 'SUM(1,2)', value: 3 });
    const parts = unzipParts(writeXlsx(workbook));
    expect(parts['xl/metadata.xml']).toBeUndefined();
    expect(parts['xl/worksheets/sheet1.xml']).toContain('<c r="A1"><f>SUM(1,2)</f><v>3</v></c>');
  });
});
