import { describe, expect, it } from 'vitest';
import { builtinFormatCode } from '../../../shared/format/catalog';
import { createPivotField, VALUES_FIELD, type PivotCache } from '../../../shared/model/pivot';
import { createSheet } from '../../../shared/model/sheet';
import { createWorkbook, type Workbook } from '../../../shared/model/workbook';
import type { WorkbookReadContext, WorkbookWriteContext } from '../../../shared/ooxml/extension';
import { el, join, kids, NS } from '../../../shared/ooxml/xml';
import { salesCache, salesTable, sumOf } from '../testData';
import { memoryPackage } from './memoryPackage';
import { pivotXlsx } from './pivotXlsx';

const WORKBOOK = 'xl/workbook.xml';
const SHEET_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';

/** Writes a workbook's PivotTables, then reads them into a copy with the same sheets. */
function roundTrip(workbook: Workbook) {
  const { writer, reader, parts } = memoryPackage();
  const formats = new Map<string, number>();
  const numFmtId = (code: string) => {
    if (!formats.has(code)) formats.set(code, 164 + formats.size);
    return formats.get(code) ?? 0;
  };
  const write: WorkbookWriteContext = {
    workbook,
    pkg: writer,
    path: WORKBOOK,
    addDxf: () => 0,
    xfOf: () => 0,
    numFmtId,
    addRel: (type, target, external) => writer.addRel(WORKBOOK, type, target, external),
  };
  const sheetIds = workbook.sheets.map((_, i) =>
    write.addRel(SHEET_REL, `xl/worksheets/sheet${String(i + 1)}.xml`),
  );
  const caches = pivotXlsx.workbook?.pivotCaches?.write?.(write);
  pivotXlsx.writePackage?.(write);
  const sheets = el(
    'sheets',
    {},
    workbook.sheets.map((s, i) =>
      el('sheet', { name: s.name, sheetId: s.id, 'r:id': sheetIds[i] }),
    ),
  );
  writer.addPart(
    WORKBOOK,
    'main',
    el('workbook', { xmlns: NS.main, 'xmlns:r': NS.r }, sheets, join([caches])),
  );

  const copy = createWorkbook();
  copy.sheets = workbook.sheets.map((s) => createSheet(s.id, s.name));
  const codes = new Map([...formats].map(([code, id]) => [id, code]));
  const read: WorkbookReadContext = {
    workbook: copy,
    pkg: reader,
    path: WORKBOOK,
    rels: reader.rels(WORKBOOK),
    dxfs: [],
    numFmtCode: (id) => codes.get(id) ?? builtinFormatCode(id),
    sheetAt: (i) => copy.sheets[i],
  };
  const root = reader.xml(WORKBOOK)?.documentElement;
  pivotXlsx.workbook?.pivotCaches?.read?.(kids(root, 'pivotCaches'), read);
  pivotXlsx.readPackage?.(read);
  return { copy, parts };
}

function salesBook(): Workbook {
  const workbook = createWorkbook();
  workbook.sheets.push(createSheet(2, 'Data'));
  workbook.pivotCaches = [
    { ...salesCache(), refreshOnLoad: true, refreshed: '2024-03-05T10:20:30.000Z' },
  ];
  return workbook;
}

describe('pivotXlsx', () => {
  it('writes the parts, relationships and content types Excel expects', () => {
    const workbook = salesBook();
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    sheet.pivotTables = [salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] })];
    const { parts } = roundTrip(workbook);
    expect(parts.get('xl/pivotCache/pivotCacheDefinition1.xml')?.type).toContain(
      'pivotCacheDefinition+xml',
    );
    expect(parts.get('xl/pivotCache/pivotCacheRecords1.xml')?.data).toContain(
      '<r><x v="0"/><x v="0"/><x v="0"/><x v="0"/><x v="0"/></r>',
    );
    const table = parts.get('xl/pivotTables/pivotTable1.xml')?.data ?? '';
    expect(table).toContain(
      '<location ref="A3:B7" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/>',
    );
    expect(table).toContain('<rowFields count="1"><field x="0"/></rowFields>');
    expect(table).toContain('<dataField name="Sum of Sales" fld="3" baseField="0" baseItem="0"/>');
  });

  it('reads back caches and tables as they were written', () => {
    const workbook = salesBook();
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    const table = salesTable({
      rows: [0, VALUES_FIELD],
      cols: [1],
      pages: [2],
      data: [
        sumOf(3, 'Sum of Sales', { numFmt: '#,##0.0' }),
        sumOf(4, 'Qty change', {
          fn: 'average',
          showAs: 'difference',
          baseField: 0,
          baseItem: { type: 'previous' },
        }),
        sumOf(3, 'Share', { showAs: 'percentOfParentRow' }),
      ],
      filters: [
        { field: 0, type: 'captionBeginsWith', value1: 'E' },
        { field: 1, type: 'valueBetween', value1: 5, value2: 50, dataField: 0 },
        { field: 1, type: 'count', value1: 3, dataField: 1, top: false },
      ],
      rowGrandTotals: false,
    });
    table.fields[0] = {
      ...createPivotField('tabular'),
      name: 'Area',
      subtotals: ['sum', 'countNums'],
      repeatLabels: true,
      blankRow: true,
      sort: 'descending',
      sortBy: 0,
      hidden: ['North'],
      collapsed: ['East'],
    };
    table.fields[2] = { ...createPivotField(), pageItem: 2 };
    table.options = { ...table.options, emptyText: '-', errorText: 'n/a', pageWrap: 2 };
    table.style = { ...table.style, name: 'PivotStyleMedium9', rowStripes: true };
    sheet.pivotTables = [table];
    const { copy } = roundTrip(workbook);
    expect(copy.pivotCaches).toEqual(workbook.pivotCaches);
    expect(copy.sheets[0]?.pivotTables).toEqual([table]);
    expect(copy.sheets[1]?.pivotTables).toBeUndefined();
  });

  it('keeps date and number groups, and the order Excel lists items in', () => {
    const cache: PivotCache = {
      id: 3,
      source: { type: 'table', name: 'Orders' },
      fields: [
        {
          name: 'Date',
          numFmt: 'm/d/yyyy',
          group: {
            base: 0,
            by: 'months',
            start: 45292,
            end: 45658,
            autoStart: true,
            autoEnd: true,
            interval: 1,
          },
        },
        {
          name: 'Amount',
          group: {
            base: 1,
            by: 'range',
            start: 0,
            end: 99,
            autoStart: false,
            autoEnd: true,
            interval: 10,
          },
        },
        {
          name: 'Years',
          group: {
            base: 0,
            by: 'years',
            start: 45292,
            end: 45658,
            autoStart: true,
            autoEnd: true,
            interval: 1,
          },
        },
      ],
      records: [
        [45300, 12],
        [45400, 55],
        [45650, 7],
      ],
      refreshOnLoad: true,
    };
    const workbook = createWorkbook();
    workbook.pivotCaches = [cache];
    const table = salesTable({
      cacheId: 3,
      rows: [2, 0],
      cols: [1],
      data: [sumOf(1, 'Sum of Amount')],
    });
    table.fields = cache.fields.map(() => createPivotField());
    table.fields[0] = { ...createPivotField(), hidden: ['Feb'] };
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    sheet.pivotTables = [table];
    const { copy, parts } = roundTrip(workbook);
    expect(parts.get('xl/pivotCache/pivotCacheDefinition1.xml')?.data).toContain(
      '<fieldGroup par="2" base="0"><rangePr groupBy="months" startDate="2024-01-01T00:00:00" endDate="2025-01-01T00:00:00"/>',
    );
    expect(copy.pivotCaches).toEqual([cache]);
    expect(copy.sheets[0]?.pivotTables).toEqual([table]);
  });
});
