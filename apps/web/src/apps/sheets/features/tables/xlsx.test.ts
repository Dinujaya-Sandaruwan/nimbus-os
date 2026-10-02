import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createSheet } from '../../shared/model/sheet';
import { addSheet, createWorkbook } from '../../shared/model/workbook';
import { readHooks, roundTrip, type HookedFile } from '../../shared/ooxml/extensionHarness';
import { NS } from '../../shared/ooxml/xml';

import { salesTable } from './testTable';
import { tablesXlsx } from './xlsx';

const TABLE_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml';
const REL_TABLE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/table';

describe('tablesXlsx', () => {
  it('writes a table part as Excel does', () => {
    const { workbook } = salesTable([
      ['Region', 'Amount'],
      ['North', 10],
    ]);
    const { file } = roundTrip(workbook, [tablesXlsx]);
    expect(file.sheets[0]).toContain('<tableParts count="1"><tablePart r:id="rId1"/></tableParts>');
    expect(file.rels.get('xl/worksheets/sheet1.xml')).toEqual([
      { id: 'rId1', type: REL_TABLE, target: 'xl/tables/table1.xml', external: false },
    ]);
    const part = file.parts.get('xl/tables/table1.xml');
    expect(part?.contentType).toBe(TABLE_TYPE);
    expect(part?.data).toContain(
      `<table xmlns="${NS.main}" id="1" name="Sales" displayName="Sales" ref="A1:B2" totalsRowShown="0">` +
        '<autoFilter ref="A1:B2"/><tableColumns count="2"><tableColumn id="1" name="Region"/>' +
        '<tableColumn id="2" name="Amount"/></tableColumns><tableStyleInfo name="TableStyleMedium2" ' +
        'showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>',
    );
  });

  it('round-trips totals, calculated columns, sort, style options and comments', () => {
    const { workbook, table } = salesTable([
      ['Region', 'Amount', 'Double'],
      ['North', 10, null],
      ['South', 20, null],
      ['Total', null, null],
    ]);
    table.totalsRow = true;
    table.comment = 'Q1 & Q2';
    table.style = {
      name: 'TableStyleLight9',
      bandedRows: false,
      bandedColumns: true,
      firstColumn: true,
      lastColumn: false,
    };
    table.columns[0]!.totalsLabel = 'Total';
    table.columns[1]!.totalsFunction = 'sum';
    table.columns[2]!.formula = '[@Amount]*2';
    table.columns[2]!.totalsFunction = 'custom';
    table.columns[2]!.totalsFormula = 'SUM([Double])/2';
    table.columns[2]!.name = 'Double\nIt';
    table.autoFilter = { range: { top: 0, left: 0, bottom: 2, right: 2 }, columns: [] };
    table.sort = {
      range: { top: 1, left: 0, bottom: 2, right: 2 },
      byColumns: false,
      caseSensitive: false,
      conditions: [
        { ref: { top: 1, left: 1, bottom: 2, right: 1 }, descending: true, sortBy: 'value' },
      ],
    };
    const { workbook: copy, file } = roundTrip(workbook, [tablesXlsx]);
    const data = String(file.parts.get('xl/tables/table1.xml')?.data);
    expect(data).toContain('ref="A1:C4" totalsRowCount="1" comment="Q1 &amp; Q2"');
    expect(data).toContain(
      '<calculatedColumnFormula>Sales[[#This Row],[Amount]]*2</calculatedColumnFormula>',
    );
    expect(data).toContain('name="Double_x000a_It" totalsRowFunction="custom"');
    expect(copy.sheets[0]?.tables).toEqual([table]);
  });

  it('keeps table ids unique across the workbook', () => {
    const { workbook, table } = salesTable([['Region'], ['North']]);
    addSheet(workbook, 'Other');
    const other = workbook.sheets[1]!;
    other.tables = [{ ...table, name: 'Costs' }];
    const { workbook: copy, file } = roundTrip(workbook, [tablesXlsx]);
    expect(file.parts.get('xl/tables/table2.xml')?.data).toContain('id="2" name="Costs"');
    expect(copy.sheets.map((sheet) => sheet.tables?.[0]?.id)).toEqual([1, 2]);
    expect(file.rels.get('xl/worksheets/sheet2.xml')?.[0]?.target).toBe('xl/tables/table2.xml');
  });

  it('reads a table Excel wrote, showing cell formulas as Sheets does', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0] ?? createSheet(1, 'Sheet1');
    putCell(sheet, 1, 2, { formula: 'Table1[[#This Row],[Amount]]*2', value: 20 });
    putCell(sheet, 3, 1, { formula: 'SUBTOTAL(109,Table1[Amount])', value: 30 });
    putCell(sheet, 0, 5, { formula: 'SUM(Table1[Amount])', value: 30 });
    workbook.names = [{ name: 'Amounts', formula: 'Table1[[#Data],[Amount]]' }];
    const file: HookedFile = {
      parts: new Map([
        [
          'xl/tables/table1.xml',
          {
            contentType: TABLE_TYPE,
            data:
              '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' +
              `<table xmlns="${NS.main}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ` +
              'mc:Ignorable="xr xr3" xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" ' +
              'xmlns:xr3="http://schemas.microsoft.com/office/spreadsheetml/2016/revision3" id="1" ' +
              'xr:uid="{6E0F2D7C-1B0B-4C58-9D4C-0F5A4A3E0B11}" name="Table1" displayName="Table1" ref="A1:C4" ' +
              'totalsRowCount="1"><autoFilter ref="A1:C3" xr:uid="{0A7B1C2D-3E4F-5061-7283-94A5B6C7D8E9}"/>' +
              '<tableColumns count="3"><tableColumn id="1" xr3:uid="{11111111-2222-3333-4444-555555555555}" ' +
              'name="Region" totalsRowLabel="Total"/><tableColumn id="2" xr3:uid="{21111111-2222-3333-4444-555555555555}" ' +
              'name="Amount" totalsRowFunction="sum"/><tableColumn id="3" xr3:uid="{31111111-2222-3333-4444-555555555555}" ' +
              'name="Double" dataDxfId="0"><calculatedColumnFormula>Table1[[#This Row],[Amount]]*2</calculatedColumnFormula>' +
              '</tableColumn></tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" ' +
              'showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>',
          },
        ],
      ]),
      rels: new Map([
        [
          'xl/worksheets/sheet1.xml',
          [{ id: 'rId1', type: REL_TABLE, target: 'xl/tables/table1.xml', external: false }],
        ],
      ]),
      dxfs: [],
      sheets: [
        `<worksheet xmlns="${NS.main}" xmlns:r="${NS.r}"><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`,
      ],
      workbook: `<workbook xmlns="${NS.main}"/>`,
    };
    readHooks(file, workbook, [tablesXlsx]);
    expect(sheet.tables).toEqual([
      {
        id: 1,
        name: 'Table1',
        range: { top: 0, left: 0, bottom: 3, right: 2 },
        headerRow: true,
        totalsRow: true,
        columns: [
          { id: 1, name: 'Region', totalsLabel: 'Total' },
          { id: 2, name: 'Amount', totalsFunction: 'sum' },
          { id: 3, name: 'Double', formula: '[@Amount]*2' },
        ],
        style: {
          name: 'TableStyleMedium2',
          firstColumn: false,
          lastColumn: false,
          bandedRows: true,
          bandedColumns: false,
        },
        autoFilter: { range: { top: 0, left: 0, bottom: 2, right: 2 }, columns: [] },
      },
    ]);
    expect(sheet.cells.get(1)?.get(2)?.formula).toBe('[@Amount]*2');
    expect(sheet.cells.get(3)?.get(1)?.formula).toBe('SUBTOTAL(109,[Amount])');
    expect(sheet.cells.get(0)?.get(5)?.formula).toBe('SUM(Table1[Amount])');
    expect(workbook.names[0]?.formula).toBe('Table1[[#Data],[Amount]]');
  });
});
