import { strFromU8, unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';

import { chartKind, createChartOfKind } from '../features/charts/chartKinds';
import { seriesFromRange } from '../features/charts/detectSeries';
import { addField } from '../features/pivot/definition';
import { draftPivot, insertRecommendedPivot } from '../features/pivot/insert';
import { getCell, putCell } from '../shared/model/cells';
import { getStyle, styleId } from '../shared/model/styles';
import { DEFAULT_TABLE_STYLE } from '../shared/model/table';
import { createWorkbook, type Workbook } from '../shared/model/workbook';

import { cellSelection } from '../shared/store/selection';
import { createSheetsStore } from '../shared/store/store';

import { FILE_FORMATS } from './fileFormats';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr'];

/** A budget a person might keep: everything the app's bar asks a file to carry. */
function budget(): Workbook {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.name = 'Budget';
  const bold = styleId(workbook.styles, {
    ...getStyle(workbook.styles, 0),
    bold: true,
    fontSize: 14,
    fill: { pattern: 'solid', color: '#D9E1F2' },
  });
  const money = styleId(workbook.styles, {
    ...getStyle(workbook.styles, 0),
    numFmt: '#,##0.00',
    fontColor: '#1F4E78',
  });
  putCell(sheet, 0, 0, { value: 'Item', style: bold });
  MONTHS.forEach((month, index) => putCell(sheet, 0, index + 1, { value: month, style: bold }));
  ['Rent', 'Food', 'Travel'].forEach((item, row) => {
    putCell(sheet, row + 1, 0, { value: item });
    MONTHS.forEach((_, col) =>
      putCell(sheet, row + 1, col + 1, { value: (row + 1) * 100 + col, style: money }),
    );
  });
  putCell(sheet, 4, 0, { value: 'Total', style: bold });
  MONTHS.forEach((_, col) => {
    const letter = String.fromCharCode(66 + col);
    putCell(sheet, 4, col + 1, {
      formula: `SUM(${letter}2:${letter}4)`,
      value: 600 + 3 * col,
      style: money,
    });
  });
  sheet.freeze = { rows: 1, cols: 1 };
  sheet.showFormulas = true;
  sheet.merges.push({ top: 6, left: 0, bottom: 6, right: 4 });
  sheet.colWidths.set(0, 140);
  sheet.conditionalFormats = [
    {
      ranges: [{ top: 1, left: 1, bottom: 3, right: 4 }],
      stopIfTrue: false,
      type: 'cellIs',
      operator: 'greaterThan',
      formula1: '250',
      format: { fill: { pattern: 'solid', color: '#FFC7CE' }, bold: true },
    },
  ];
  sheet.validations = [
    {
      ranges: [{ top: 1, left: 5, bottom: 3, right: 5 }],
      type: 'list',
      operator: 'between',
      formula1: '"Paid,Due"',
      allowBlank: true,
      inCellDropdown: true,
      showInputMessage: false,
      showErrorMessage: true,
      errorStyle: 'stop',
    },
  ];
  const spec = chartKind('clustered-column');
  if (!spec) throw new Error('no column chart');
  const range = { top: 0, left: 0, bottom: 3, right: 4 };
  const { series } = seriesFromRange(workbook, sheet, range, spec.type);
  sheet.charts = [
    createChartOfKind(
      1,
      {
        from: { row: 8, col: 0, rowOffset: 0, colOffset: 0 },
        to: { row: 22, col: 5, rowOffset: 0, colOffset: 0 },
      },
      spec,
      series,
    ),
  ];
  return workbook;
}

/** Every part, parsed as XML; a part that doesn't parse fails the test that reads it. */
function partsOf(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  const texts = Object.fromEntries(
    Object.entries(files)
      .filter(([path]) => /\.(xml|rels)$/.test(path))
      .map(([path, data]) => [path, strFromU8(data)]),
  );
  return { paths: Object.keys(files), texts };
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
const all = (doc: Document, name: string) => [...doc.getElementsByTagNameNS('*', name)];

describe('a budget through .xlsx', () => {
  let bytes: Uint8Array;
  let parts: ReturnType<typeof partsOf>;
  beforeAll(() => {
    bytes = FILE_FORMATS.writeXlsx(budget());
    parts = partsOf(bytes);
  });

  it('writes only well-formed parts, each declared and each relationship resolving', () => {
    for (const [path, xml] of Object.entries(parts.texts))
      expect(all(parse(xml), 'parsererror'), path).toHaveLength(0);

    const types = parse(parts.texts['[Content_Types].xml']!);
    const defaults = all(types, 'Default').map((each) => each.getAttribute('Extension'));
    const overrides = all(types, 'Override').map((each) => each.getAttribute('PartName'));
    for (const path of parts.paths) {
      if (path === '[Content_Types].xml') continue;
      const extension = path.slice(path.lastIndexOf('.') + 1);
      expect(defaults.includes(extension) || overrides.includes(`/${path}`), path).toBe(true);
    }
    for (const name of overrides) expect(parts.paths, `${name}`).toContain(name?.slice(1));

    for (const [path, xml] of Object.entries(parts.texts)) {
      if (!path.endsWith('.rels')) continue;
      const folder = path.replace(/_rels\/[^/]*$/, '');
      for (const rel of all(parse(xml), 'Relationship')) {
        if (rel.getAttribute('TargetMode') === 'External') continue;
        const target = rel.getAttribute('Target') ?? '';
        const resolved = target.startsWith('/')
          ? target.slice(1)
          : new URL(target, `file:///${folder}`).pathname.slice(1);
        expect(parts.paths, `${path} -> ${target}`).toContain(resolved);
      }
    }
  });

  it('writes the formulas, styles and sheet settings Excel reads', () => {
    const sheet = parse(parts.texts['xl/worksheets/sheet1.xml']!);
    const totals = all(sheet, 'c').filter((cell) => cell.getAttribute('r') === 'B5');
    expect(totals[0]?.getElementsByTagNameNS('*', 'f')[0]?.textContent).toBe('SUM(B2:B4)');
    expect(totals[0]?.getElementsByTagNameNS('*', 'v')[0]?.textContent).toBe('600');

    const styleIndex = Number(totals[0]?.getAttribute('s'));
    const styles = parse(parts.texts['xl/styles.xml']!);
    const xf = all(styles, 'cellXfs')[0]?.children[styleIndex];
    const formats = all(styles, 'numFmt');
    const format = formats.find(
      (each) => each.getAttribute('numFmtId') === xf?.getAttribute('numFmtId'),
    );
    // #,##0.00 is built in as 4; a custom entry would do too.
    expect(format?.getAttribute('formatCode') ?? xf?.getAttribute('numFmtId')).toMatch(
      /^(4|#,##0\.00)$/,
    );

    const pane = all(sheet, 'pane')[0];
    expect(pane?.getAttribute('state')).toBe('frozen');
    expect(pane?.getAttribute('ySplit')).toBe('1');
    expect(pane?.getAttribute('xSplit')).toBe('1');
    expect(all(sheet, 'sheetView')[0]?.getAttribute('showFormulas')).toBe('1');
    expect(all(sheet, 'mergeCell')[0]?.getAttribute('ref')).toBe('A7:E7');
    const rule = all(sheet, 'cfRule')[0];
    expect(rule?.getAttribute('type')).toBe('cellIs');
    expect(rule?.getAttribute('operator')).toBe('greaterThan');
    expect(all(sheet, 'dataValidation')[0]?.getAttribute('type')).toBe('list');
  });

  it('writes a chart that points back at the cells', () => {
    const chartPath = parts.paths.find((path) => /xl\/charts\/chart\d+\.xml$/.test(path));
    expect(chartPath).toBeDefined();
    const chart = parse(parts.texts[chartPath!]!);
    expect(all(chart, 'barChart')).toHaveLength(1);
    const refs = all(chart, 'f').map((each) => each.textContent);
    // Wider than tall, so each row is a series with the months along the axis.
    expect(refs).toContain('Budget!$B$2:$E$2');
    expect(refs).toContain('Budget!$B$1:$E$1');
    expect(refs).toContain('Budget!$A$2');
    const anchor = parse(parts.texts['xl/drawings/drawing1.xml']!);
    expect(all(anchor, 'twoCellAnchor')).toHaveLength(1);
  });

  it('reads back what it wrote', async () => {
    const { workbook } = await FILE_FORMATS.readXlsx(bytes);
    const sheet = workbook.sheets[0]!;
    expect(sheet.name).toBe('Budget');
    expect(getCell(sheet, 4, 1)?.formula).toBe('SUM(B2:B4)');
    const style = getStyle(workbook.styles, getCell(sheet, 2, 2)?.style);
    expect(style.numFmt).toBe('#,##0.00');
    expect(style.fontColor).toBe('#1F4E78');
    expect(getStyle(workbook.styles, getCell(sheet, 0, 1)?.style).bold).toBe(true);
    expect(sheet.freeze).toMatchObject({ rows: 1, cols: 1 });
    expect(sheet.showFormulas).toBe(true);
    expect(sheet.merges).toEqual([{ top: 6, left: 0, bottom: 6, right: 4 }]);
    expect(sheet.conditionalFormats).toHaveLength(1);
    expect(sheet.validations?.[0]?.formula1).toBe('"Paid,Due"');
    expect(sheet.charts).toHaveLength(1);
    expect(sheet.charts?.[0]?.series).toHaveLength(budget().sheets[0]!.charts![0]!.series.length);
  });

  it('keeps a table and a PivotTable, parts and all', async () => {
    const store = createSheetsStore(createWorkbook());
    const source = store.getState().activeSheet;
    const rows = [
      ['Region', 'Sales'],
      ['East', '10'],
      ['East', '20'],
      ['West', '30'],
    ];
    store.getState().transact('Typing', (tx) => {
      rows.forEach((line, r) => line.forEach((text, c) => tx.enter(source, r, c, text)));
    });
    store.getState().select(cellSelection(1, 0));
    const draft = draftPivot(store);
    if ('error' in draft) throw new Error(draft.error);
    const { cache, table } = draft.made;
    const built = addField(cache, addField(cache, table, 0, 'rows'), 1, 'data');
    expect(insertRecommendedPivot(store, draft.source, built)).toBeUndefined();
    const workbook = store.getState().engine.workbook;
    const data = workbook.sheets.find((sheet) => sheet.id === source);
    if (!data) throw new Error('no source sheet');
    data.tables = [
      {
        id: 1,
        name: 'Sales',
        range: { top: 0, left: 0, bottom: 3, right: 1 },
        headerRow: true,
        totalsRow: false,
        columns: [
          { id: 1, name: 'Region' },
          { id: 2, name: 'Sales' },
        ],
        style: DEFAULT_TABLE_STYLE,
      },
    ];
    const saved = FILE_FORMATS.writeXlsx(workbook);
    const { paths, texts } = partsOf(saved);
    for (const [path, xml] of Object.entries(texts))
      expect(all(parse(xml), 'parsererror'), path).toHaveLength(0);
    expect(paths.some((path) => /xl\/tables\/table\d+\.xml$/.test(path))).toBe(true);
    expect(paths.some((path) => /pivotTables\/pivotTable\d+\.xml$/.test(path))).toBe(true);
    expect(paths.some((path) => /pivotCache\/pivotCacheDefinition\d+\.xml$/.test(path))).toBe(true);

    const back = (await FILE_FORMATS.readXlsx(saved)).workbook;
    const readData = back.sheets.find((sheet) => sheet.name === data.name);
    expect(readData?.tables?.[0]?.name).toBe('Sales');
    const withPivot = back.sheets.find((sheet) => sheet.pivotTables?.length);
    expect(withPivot?.pivotTables?.[0]?.rows).toEqual([0]);
    expect(getCell(withPivot!, 3, 1)?.value).toBe(30);
  });
});
