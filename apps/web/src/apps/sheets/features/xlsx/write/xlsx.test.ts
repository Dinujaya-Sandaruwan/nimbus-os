import { describe, expect, it } from 'vitest';

import { getCell, getValue, putCell } from '../../../shared/model/cells';
import { cellError } from '../../../shared/model/values';
import { addSheet, createWorkbook, type Workbook } from '../../../shared/model/workbook';
import { unzipParts } from '../testPackage';

import { readXlsx, writeXlsx } from '../index';

const NOW = new Date('2026-01-02T03:04:05.678Z');

function sample(): Workbook {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.name = 'Data & <Stuff>';
  putCell(sheet, 0, 0, { value: 'Name' });
  putCell(sheet, 0, 1, { value: 42.5 });
  putCell(sheet, 0, 2, { value: true });
  putCell(sheet, 0, 3, { value: cellError('#N/A') });
  putCell(sheet, 1, 0, { value: '  padded\nline\r\n' });
  putCell(sheet, 1, 1, { value: 'Name' });
  putCell(sheet, 1, 2, { value: 'literal _x0041_' });
  putCell(sheet, 2, 1, { formula: 'B1*2', value: 85 });
  putCell(sheet, 2, 2, { formula: 'A1&"!"', value: 'Name!' });
  putCell(sheet, 2, 3, { formula: '1/0', value: cellError('#DIV/0!') });
  putCell(sheet, 2, 4, { formula: 'C1', value: true });
  putCell(sheet, 4, 6, { value: 1e-7 });
  sheet.colWidths.set(1, 145);
  sheet.colWidths.set(2, 145);
  sheet.hiddenCols.add(5);
  sheet.rowHeights.set(3, 40);
  sheet.hiddenRows.add(6);
  sheet.defaultRowHeight = 17;
  sheet.defaultColWidth = 72;
  sheet.merges.push({ top: 8, left: 0, bottom: 9, right: 2 });
  sheet.freeze = { rows: 3, cols: 2, top: 1 };
  sheet.zoom = 85;
  sheet.showGridlines = false;
  sheet.tabColor = { theme: 5, tint: -0.25 };
  sheet.selection = {
    active: { row: 3, col: 3 },
    ranges: [
      { top: 2, left: 2, bottom: 4, right: 4 },
      { top: 7, left: 7, bottom: 7, right: 7 },
    ],
  };
  const hidden = addSheet(workbook, 'Hidden');
  hidden.visibility = 'veryHidden';
  const last = addSheet(workbook, 'Last');
  last.tabColor = '#FF8800';
  putCell(last, 0, 0, { value: 'Name' });
  workbook.activeSheet = last.id;
  workbook.names = [
    { name: 'Rate', formula: '0.2', comment: 'Tax' },
    { name: 'Print_Area', formula: "'Data & <Stuff>'!$A$1:$D$10", scope: 1 },
    { name: 'Local', formula: 'Last!$A$1', scope: last.id, hidden: true },
  ];
  workbook.calc = { mode: 'manual', iterate: true, maxIterations: 20, maxChange: 0.5 };
  workbook.date1904 = true;
  workbook.properties = { title: 'Budget', creator: 'Ada', company: 'Acme' };
  workbook.theme = {
    ...workbook.theme,
    name: 'Mine',
    colors: { ...workbook.theme.colors, accent1: '#123456' },
  };
  return workbook;
}

describe('writeXlsx', () => {
  it('saves a workbook that reads back the same', async () => {
    const { workbook, recalculate } = await readXlsx(writeXlsx(sample(), { now: NOW }));
    expect(recalculate).toBe(false);
    const [data, hidden, last] = workbook.sheets;
    expect(workbook.sheets.map((s) => [s.name, s.visibility])).toEqual([
      ['Data & <Stuff>', 'visible'],
      ['Hidden', 'veryHidden'],
      ['Last', 'visible'],
    ]);
    expect(hidden).toBeDefined();
    expect(workbook.activeSheet).toBe(last!.id);
    const sheet = data!;
    expect([0, 1, 2, 3].map((col) => getValue(sheet, 0, col))).toEqual([
      'Name',
      42.5,
      true,
      cellError('#N/A'),
    ]);
    expect(getValue(sheet, 1, 0)).toBe('  padded\nline\r\n');
    expect(getValue(sheet, 1, 2)).toBe('literal _x0041_');
    expect(getCell(sheet, 2, 1)).toEqual({ formula: 'B1*2', value: 85 });
    expect(getCell(sheet, 2, 2)).toEqual({ formula: 'A1&"!"', value: 'Name!' });
    expect(getCell(sheet, 2, 3)).toEqual({ formula: '1/0', value: cellError('#DIV/0!') });
    expect(getCell(sheet, 2, 4)).toEqual({ formula: 'C1', value: true });
    expect(getValue(sheet, 4, 6)).toBe(1e-7);

    expect([...sheet.colWidths]).toEqual([
      [1, 145],
      [2, 145],
    ]);
    expect([...sheet.hiddenCols]).toEqual([5]);
    expect([...sheet.rowHeights]).toEqual([[3, 40]]);
    expect([...sheet.hiddenRows]).toEqual([6]);
    expect([sheet.defaultColWidth, sheet.defaultRowHeight]).toEqual([72, 17]);
    expect(sheet.merges).toEqual([{ top: 8, left: 0, bottom: 9, right: 2 }]);
    expect(sheet.freeze).toEqual({ rows: 3, cols: 2, top: 1 });
    expect([sheet.zoom, sheet.showGridlines]).toEqual([85, false]);
    expect(sheet.tabColor).toEqual({ theme: 5, tint: -0.25 });
    expect(sheet.selection).toEqual(sample().sheets[0]!.selection);
    expect(last!.tabColor).toBe('#FF8800');

    expect(workbook.names).toEqual([
      { name: 'Rate', formula: '0.2', comment: 'Tax' },
      { name: 'Print_Area', formula: "'Data & <Stuff>'!$A$1:$D$10", scope: 1 },
      { name: 'Local', formula: 'Last!$A$1', scope: 3, hidden: true },
    ]);
    expect(workbook.calc).toEqual({
      mode: 'manual',
      iterate: true,
      maxIterations: 20,
      maxChange: 0.5,
    });
    expect(workbook.date1904).toBe(true);
    expect(workbook.properties).toEqual({
      title: 'Budget',
      creator: 'Ada',
      company: 'Acme',
      created: '2026-01-02T03:04:05Z',
      modified: '2026-01-02T03:04:05Z',
    });
    expect(workbook.theme.name).toBe('Mine');
    expect(workbook.theme.colors.accent1).toBe('#123456');
  });

  it('lays the package out as Excel does', () => {
    const parts = unzipParts(writeXlsx(sample(), { now: NOW }));
    expect(Object.keys(parts).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/app.xml',
      'docProps/core.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/sharedStrings.xml',
      'xl/styles.xml',
      'xl/theme/theme1.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
      'xl/worksheets/sheet3.xml',
    ]);
    const types = parts['[Content_Types].xml']!;
    expect(types).toContain(
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    );
    const sml = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    for (const [path, type] of [
      ['xl/workbook.xml', `${sml}.sheet.main+xml`],
      ['xl/worksheets/sheet2.xml', `${sml}.worksheet+xml`],
      ['xl/styles.xml', `${sml}.styles+xml`],
      ['xl/sharedStrings.xml', `${sml}.sharedStrings+xml`],
      ['xl/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml'],
      ['docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
    ])
      expect(types).toContain(`<Override PartName="/${path}" ContentType="${type}"/>`);
    expect(parts['xl/_rels/workbook.xml.rels']).toContain('Target="worksheets/sheet1.xml"');
    expect(parts['_rels/.rels']).toContain('Target="xl/workbook.xml"');

    const order = (xml: string, names: string[]) =>
      names.map((name) => xml.indexOf(`<${name}`)).filter((at) => at >= 0);
    const ascending = (list: number[]) => list.every((at, i) => i === 0 || at > list[i - 1]!);
    const sheet1 = parts['xl/worksheets/sheet1.xml']!;
    const sheetOrder = order(sheet1, [
      'sheetPr',
      'dimension',
      'sheetViews',
      'sheetFormatPr',
      'cols',
      'sheetData',
      'mergeCells',
      'pageMargins',
    ]);
    expect(sheetOrder).toHaveLength(8);
    expect(ascending(sheetOrder)).toBe(true);
    const book = parts['xl/workbook.xml']!;
    const bookOrder = order(book, ['workbookPr', 'bookViews', 'sheets', 'definedNames', 'calcPr']);
    expect(bookOrder).toHaveLength(5);
    expect(ascending(bookOrder)).toBe(true);

    expect(sheet1).toContain('<dimension ref="A1:G5"/>');
    expect(sheet1).toContain(
      '<pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/>',
    );
    expect(sheet1).toMatch(/<sheetView [^>]*topLeftCell="A2"/);
    expect(sheet1).toContain('<row r="4" ht="30" customHeight="1"/>');
    expect(sheet1).toContain('<c r="B3"><f>B1*2</f><v>85</v></c>');
    expect(sheet1).toContain('<c r="C3" t="str"><f>A1&amp;&quot;!&quot;</f><v>Name!</v></c>');
    expect(sheet1).toContain('<col min="2" max="3" width="20.7109375" customWidth="1"/>');
    expect(book).toContain('<definedName name="_xlnm.Print_Area" localSheetId="0">');
    expect(book).toContain(
      '<workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="12300" activeTab="2"/>',
    );
    const sst = parts['xl/sharedStrings.xml']!;
    expect(sst).toContain('count="5" uniqueCount="3"');
    expect(sst).toContain('<t xml:space="preserve">  padded\nline_x000D_\n</t>');
    expect(sst).toContain('<t>literal _x005F_x0041_</t>');
    expect(parts['xl/styles.xml']).toContain('<cellXfs count="1">');
  });

  it('asks Excel to calculate formulas saved without values', async () => {
    const workbook = createWorkbook();
    putCell(workbook.sheets[0]!, 0, 0, { formula: 'SUM(1,2)', value: null });
    const bytes = writeXlsx(workbook);
    expect(unzipParts(bytes)['xl/workbook.xml']).toContain('fullCalcOnLoad="1"');
    expect((await readXlsx(bytes)).recalculate).toBe(true);
  });

  it('keeps a visible sheet in front', () => {
    const workbook = createWorkbook();
    workbook.sheets[0]!.visibility = 'hidden';
    addSheet(workbook, 'Two').visibility = 'hidden';
    const book = unzipParts(writeXlsx(workbook))['xl/workbook.xml']!;
    expect(book).toContain('<sheet name="Sheet1" sheetId="1" r:id="rId1"/>');
    expect(book).toContain('<sheet name="Two" sheetId="2" state="hidden" r:id="rId2"/>');
  });
});
