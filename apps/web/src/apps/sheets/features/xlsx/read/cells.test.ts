import { describe, expect, it } from 'vitest';

import { getCell, getValue } from '../../../shared/model/cells';
import { cellError } from '../../../shared/model/values';
import { excelPackage, worksheet, zipParts } from '../testPackage';

import { readXlsx, XlsxError } from '../index';

const SST = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3">
<si><t>Hello</t></si>
<si><r><rPr><b/></rPr><t xml:space="preserve">Bold </t></r><r><t>and plain</t></r><rPh sb="0" eb="1"><t>ignored</t></rPh></si>
<si><t>Line_x000D_break</t></si>
</sst>`;

describe('readXlsx: sheets and cells', () => {
  it('reads sheets in order with their names and visibility', async () => {
    const { workbook } = await readXlsx(
      excelPackage(
        { First: worksheet('<sheetData/>'), Hidden: worksheet(''), Last: worksheet('') },
        {
          sheetAttrs: { Hidden: ' state="hidden"' },
          before: '<bookViews><workbookView activeTab="2"/></bookViews>',
        },
      ),
    );
    expect(workbook.sheets.map((s) => [s.id, s.name, s.visibility])).toEqual([
      [1, 'First', 'visible'],
      [2, 'Hidden', 'hidden'],
      [3, 'Last', 'visible'],
    ]);
    expect(workbook.activeSheet).toBe(3);
    expect(workbook.nextSheetId).toBe(4);
  });

  it('reads every type of cell value', async () => {
    const xml = worksheet(`<sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>42.5</v></c><c r="C1" t="b"><v>1</v></c><c r="D1" t="e"><v>#DIV/0!</v></c></row>
      <row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="inlineStr"><is><t>inline</t></is></c><c r="C2" t="d"><v>2024-03-01T12:00:00</v></c><c r="D2" t="s"><v>2</v></c></row>
      <row r="5"><c r="C5" t="str"><f>"a"&amp;"b"</f><v>ab</v></c></row>
    </sheetData>`);
    const { workbook, recalculate } = await readXlsx(
      excelPackage({ Sheet1: xml }, { parts: { 'xl/sharedStrings.xml': SST } }),
    );
    const sheet = workbook.sheets[0]!;
    expect(getValue(sheet, 0, 0)).toBe('Hello');
    expect(getValue(sheet, 0, 1)).toBe(42.5);
    expect(getValue(sheet, 0, 2)).toBe(true);
    expect(getValue(sheet, 0, 3)).toBe(cellError('#DIV/0!'));
    expect(getValue(sheet, 1, 0)).toBe('Bold and plain');
    expect(getValue(sheet, 1, 1)).toBe('inline');
    expect(getValue(sheet, 1, 2)).toBe(45352.5);
    expect(getValue(sheet, 1, 3)).toBe('Line\rbreak');
    expect(getCell(sheet, 4, 2)).toEqual({ formula: '"a"&"b"', value: 'ab' });
    expect(recalculate).toBe(false);
  });

  it('reads rows and cells that leave out their positions', async () => {
    const xml = worksheet(
      '<sheetData><row><c><v>1</v></c><c><v>2</v></c></row><row><c r="B2"><v>3</v></c><c><v>4</v></c></row></sheetData>',
    );
    const { workbook } = await readXlsx(excelPackage({ S: xml }));
    const sheet = workbook.sheets[0]!;
    expect([getValue(sheet, 0, 0), getValue(sheet, 0, 1)]).toEqual([1, 2]);
    expect([getValue(sheet, 1, 1), getValue(sheet, 1, 2)]).toEqual([3, 4]);
  });

  it('strips function prefixes and asks for calculation when values are missing', async () => {
    const xml = worksheet(`<sheetData><row r="1">
      <c r="A1"><f>_xlfn.XLOOKUP(1,B:B,C:C)</f><v>3</v></c>
      <c r="B1"><f>_xlfn._xlws.FILTER(C1:C3,C1:C3&gt;0)</f></c>
      <c r="C1"><f>_xlfn.SINGLE(D1:D3)+_xlfn.ANCHORARRAY(E1)</f><v>0</v></c>
      <c r="D1"><f>_xlfn.LET(_xlpm.x,2,_xlpm.x*3)</f><v>6</v></c>
      <c r="E1"><f>[1]Other!A1</f><v>5</v></c>
    </row></sheetData>`);
    const { workbook, recalculate } = await readXlsx(excelPackage({ S: xml }));
    const sheet = workbook.sheets[0]!;
    expect(getCell(sheet, 0, 0)?.formula).toBe('XLOOKUP(1,B:B,C:C)');
    expect(getCell(sheet, 0, 1)).toEqual({ formula: 'FILTER(C1:C3,C1:C3>0)', value: null });
    expect(getCell(sheet, 0, 2)?.formula).toBe('@D1:D3+E1#');
    expect(getCell(sheet, 0, 3)?.formula).toBe('LET(x,2,x*3)');
    expect(getCell(sheet, 0, 4)?.formula).toBe('[1]Other!A1');
    expect(recalculate).toBe(true);
  });

  it('reads 1904 dates', async () => {
    const xml = worksheet(
      '<sheetData><row r="1"><c r="A1" t="d"><v>1904-01-02</v></c></row></sheetData>',
    );
    const { workbook } = await readXlsx(
      excelPackage({ S: xml }, { before: '<workbookPr date1904="1"/>' }),
    );
    expect(workbook.date1904).toBe(true);
    expect(getValue(workbook.sheets[0]!, 0, 0)).toBe(1);
  });

  it('renames sheets whose names Excel would refuse', async () => {
    const { workbook } = await readXlsx(
      excelPackage({ 'a/b': worksheet(''), Same: worksheet(''), same: worksheet('') }),
    );
    expect(workbook.sheets.map((s) => s.name)).toEqual(['Sheet1', 'Same', 'same (2)']);
  });

  it('skips parts it doesn’t know and survives broken ones', async () => {
    const bytes = excelPackage(
      { Good: worksheet('<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>') },
      { parts: { 'xl/sharedStrings.xml': '<sst><si>', 'xl/vbaProject.bin': 'binary' } },
    );
    const { workbook } = await readXlsx(bytes);
    expect(getValue(workbook.sheets[0]!, 0, 0)).toBe(1);
  });

  it('refuses files that aren’t workbooks', async () => {
    await expect(readXlsx(new Uint8Array([1, 2, 3]))).rejects.toThrow(XlsxError);
    await expect(readXlsx(zipParts({ 'hello.txt': 'hi' }))).rejects.toThrow(XlsxError);
  });
});
