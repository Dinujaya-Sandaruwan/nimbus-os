import { describe, expect, it } from 'vitest';

import { getStyle } from '../../../shared/model/styles';
import { excelPackage, worksheet } from '../testPackage';

import { readXlsx } from '../index';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const STYLES = `<?xml version="1.0"?><styleSheet xmlns="${MAIN}">
  <fonts count="2"><font><sz val="11"/><color theme="1"/><name val="Calibri"/></font><font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border/></borders>
  <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/></cellXfs>
</styleSheet>`;

describe('readXlsx: sizes, views and names', () => {
  it('reads column widths, row heights, hidden rows and columns, and their styles', async () => {
    const xml = worksheet(`
      <sheetViews><sheetView workbookViewId="0"/></sheetViews>
      <sheetFormatPr defaultRowHeight="15" x14ac:dyDescent="0.25" xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac"/>
      <cols><col min="1" max="1" width="9.140625" style="1"/><col min="2" max="3" width="20.7109375" customWidth="1"/><col min="5" max="5" width="0" hidden="1" customWidth="1"/></cols>
      <sheetData>
        <row r="2" ht="30" customHeight="1"><c r="A2"><v>1</v></c></row>
        <row r="3" ht="18.75"><c r="A3"><v>2</v></c></row>
        <row r="4" hidden="1" s="1" customFormat="1"/>
        <row r="5" s="1"/>
      </sheetData>`);
    const { workbook } = await readXlsx(
      excelPackage({ S: xml }, { parts: { 'xl/styles.xml': STYLES } }),
    );
    const sheet = workbook.sheets[0]!;
    expect([sheet.defaultColWidth, sheet.defaultRowHeight]).toEqual([64, 20]);
    expect([...sheet.colWidths]).toEqual([
      [1, 145],
      [2, 145],
      [4, 0],
    ]);
    expect([...sheet.hiddenCols]).toEqual([4]);
    expect([...sheet.rowHeights]).toEqual([[1, 40]]);
    expect([...sheet.hiddenRows]).toEqual([3]);
    expect(getStyle(workbook.styles, sheet.colStyles.get(0)).bold).toBe(true);
    expect([...sheet.rowStyles.keys()]).toEqual([3]);
  });

  it('reads LibreOffice’s default sizes and Excel’s base width', async () => {
    const { workbook } = await readXlsx(
      excelPackage({
        Libre: worksheet(
          '<sheetFormatPr defaultColWidth="11.53515625" defaultRowHeight="12.8" zeroHeight="false" outlineLevelRow="0" outlineLevelCol="0"/><cols><col collapsed="false" customWidth="false" hidden="false" outlineLevel="0" max="1025" min="1" style="0" width="11.53515625"/></cols><sheetData/>',
        ),
        Base: worksheet('<sheetFormatPr baseColWidth="10" defaultRowHeight="15"/><sheetData/>'),
      }),
    );
    const [libre, base] = workbook.sheets;
    expect([libre!.defaultColWidth, libre!.defaultRowHeight, libre!.colWidths.size]).toEqual([
      81, 17, 0,
    ]);
    expect(base!.defaultColWidth).toBe(80);
  });

  it('reads merges, frozen panes, zoom, gridlines and the selection', async () => {
    const xml = worksheet(`
      <sheetViews><sheetView showGridLines="0" tabSelected="1" zoomScale="125" zoomScaleNormal="100" workbookViewId="0">
        <pane xSplit="1" ySplit="2" topLeftCell="B3" activePane="bottomRight" state="frozen"/>
        <selection pane="topRight" activeCell="B1" sqref="B1"/>
        <selection pane="bottomLeft" activeCell="A3" sqref="A3"/>
        <selection pane="bottomRight" activeCell="D5" sqref="C4:E6 G8"/>
      </sheetView></sheetViews>
      <sheetData/>
      <mergeCells count="3"><mergeCell ref="A1:C1"/><mergeCell ref="B5:B5"/><mergeCell ref="D2:E3"/></mergeCells>`);
    const { workbook } = await readXlsx(excelPackage({ S: xml }));
    const sheet = workbook.sheets[0]!;
    expect(sheet.merges).toEqual([
      { top: 0, left: 0, bottom: 0, right: 2 },
      { top: 1, left: 3, bottom: 2, right: 4 },
    ]);
    expect(sheet.freeze).toEqual({ rows: 2, cols: 1 });
    expect([sheet.zoom, sheet.showGridlines]).toEqual([125, false]);
    expect(sheet.selection).toEqual({
      active: { row: 4, col: 3 },
      ranges: [
        { top: 3, left: 2, bottom: 5, right: 4 },
        { top: 7, left: 6, bottom: 7, right: 6 },
      ],
    });
  });

  it('reads panes frozen while the sheet was scrolled', async () => {
    const xml = worksheet(
      '<sheetViews><sheetView topLeftCell="A11" workbookViewId="0"><pane ySplit="15" topLeftCell="A16" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData/>',
    );
    const { workbook } = await readXlsx(excelPackage({ S: xml }));
    expect(workbook.sheets[0]!.freeze).toEqual({ rows: 15, cols: 0, top: 10 });
  });

  it('leaves split panes unfrozen', async () => {
    const xml = worksheet(
      '<sheetViews><sheetView workbookViewId="0"><pane xSplit="2000" ySplit="1500" topLeftCell="C4"/><selection activeCell="B2" sqref="B2"/></sheetView></sheetViews><sheetData/>',
    );
    const { workbook } = await readXlsx(excelPackage({ S: xml }));
    expect(workbook.sheets[0]!.freeze).toBeNull();
    expect(workbook.sheets[0]!.selection.active).toEqual({ row: 1, col: 1 });
  });

  it('reads defined names, print areas and calculation settings', async () => {
    const { workbook, recalculate } = await readXlsx(
      excelPackage(
        { Data: worksheet('<sheetData/>'), Report: worksheet('<sheetData/>') },
        {
          after: `<definedNames>
            <definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Data!$A$1:$C$9</definedName>
            <definedName name="_xlnm.Print_Area" localSheetId="1">Report!$A$1:$F$40</definedName>
            <definedName name="_xlnm.Print_Titles" localSheetId="1">Report!$1:$2</definedName>
            <definedName name="Rate" comment="Tax">0.2</definedName>
            <definedName name="Total" localSheetId="1">_xlfn.SINGLE(Data!$B:$B)</definedName>
            <definedName name="rate">1</definedName>
            <definedName name="Lost" localSheetId="7">Data!$A$1</definedName>
          </definedNames>
          <calcPr calcId="191029" calcMode="manual" iterate="1" iterateCount="50" iterateDelta="0.01" fullCalcOnLoad="1"/>`,
        },
      ),
    );
    expect(workbook.names).toEqual([
      { name: '_FilterDatabase', formula: 'Data!$A$1:$C$9', scope: 1, hidden: true },
      { name: 'Print_Area', formula: 'Report!$A$1:$F$40', scope: 2 },
      { name: 'Print_Titles', formula: 'Report!$1:$2', scope: 2 },
      { name: 'Rate', formula: '0.2', comment: 'Tax' },
      { name: 'Total', formula: '@Data!$B:$B', scope: 2 },
    ]);
    expect(workbook.calc).toEqual({
      mode: 'manual',
      iterate: true,
      maxIterations: 50,
      maxChange: 0.01,
    });
    expect(recalculate).toBe(true);
  });

  it('reads the document properties', async () => {
    const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
      <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
    </Relationships>`;
    const core = `<?xml version="1.0"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
      <dc:title>Budget</dc:title><dc:creator>Ada</dc:creator><cp:lastModifiedBy>Grace</cp:lastModifiedBy>
      <dcterms:created xsi:type="dcterms:W3CDTF">2024-01-02T03:04:05Z</dcterms:created><cp:keywords></cp:keywords>
    </cp:coreProperties>`;
    const app = `<?xml version="1.0"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application><Company>Acme</Company></Properties>`;
    const { workbook } = await readXlsx(
      excelPackage(
        { S: worksheet('<sheetData/>') },
        { parts: { '_rels/.rels': rels, 'docProps/core.xml': core, 'docProps/app.xml': app } },
      ),
    );
    expect(workbook.properties).toEqual({
      title: 'Budget',
      creator: 'Ada',
      lastModifiedBy: 'Grace',
      created: '2024-01-02T03:04:05Z',
      company: 'Acme',
    });
  });
});
