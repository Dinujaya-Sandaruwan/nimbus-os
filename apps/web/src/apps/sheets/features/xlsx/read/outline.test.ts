import { describe, expect, it } from 'vitest';

import { putCell } from '../../../shared/model/cells';
import { createOutline } from '../../../shared/model/outline';
import { createWorkbook } from '../../../shared/model/workbook';
import { excelPackage, unzipParts, worksheet } from '../testPackage';

import { readXlsx, writeXlsx } from '../index';

describe('outline in .xlsx', () => {
  it('reads levels, collapsed summaries and summary placement as Excel writes them', async () => {
    const xml = worksheet(`
      <sheetPr><outlinePr summaryBelow="0"/></sheetPr>
      <sheetFormatPr defaultRowHeight="15" outlineLevelRow="2" outlineLevelCol="1"/>
      <cols><col min="2" max="3" width="9.140625" hidden="1" outlineLevel="1"/><col min="4" max="4" width="9.140625" collapsed="1"/><col min="5" max="9" width="9" outlineLevel="0" collapsed="0"/></cols>
      <sheetData>
        <row r="2" outlineLevel="1"><c r="A2"><v>1</v></c></row>
        <row r="3" hidden="1" outlineLevel="2"/>
        <row r="4" collapsed="1" outlineLevel="1"/>
      </sheetData>`);
    const { workbook } = await readXlsx(excelPackage({ S: xml }));
    const outline = workbook.sheets[0]!.outline!;
    expect([...outline.rows]).toEqual([
      [1, 1],
      [2, 2],
      [3, 1],
    ]);
    expect([...outline.cols]).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect([...outline.collapsedRows, ...outline.collapsedCols]).toEqual([3, 3]);
    expect([outline.summaryBelow, outline.summaryRight]).toEqual([false, true]);
  });

  it('leaves sheets without groups with no outline', async () => {
    const { workbook } = await readXlsx(
      excelPackage({
        S: worksheet('<cols><col min="1" max="3" outlineLevel="0"/></cols><sheetData/>'),
      }),
    );
    expect(workbook.sheets[0]!.outline).toBeUndefined();
  });

  it('writes what it reads back', async () => {
    const book = createWorkbook();
    const sheet = book.sheets[0]!;
    putCell(sheet, 0, 0, { value: 1 });
    sheet.outline = {
      ...createOutline(),
      rows: new Map([
        [1, 1],
        [2, 2],
      ]),
      cols: new Map([[4, 3]]),
      collapsedRows: new Set([3]),
      summaryRight: false,
    };
    sheet.hiddenRows.add(2);
    const bytes = writeXlsx(book);
    const xml = unzipParts(bytes)['xl/worksheets/sheet1.xml']!;
    expect(xml).toContain('<outlinePr summaryRight="0"/>');
    expect(xml).toMatch(/<sheetFormatPr [^>]*outlineLevelRow="2" outlineLevelCol="3"/);
    const back = (await readXlsx(bytes)).workbook.sheets[0]!;
    expect(back.outline).toEqual(sheet.outline);
  });
});
