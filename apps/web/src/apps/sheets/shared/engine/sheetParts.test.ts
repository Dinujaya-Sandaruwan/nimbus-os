import { describe, expect, it } from 'vitest';

import { createChart, type Chart } from '../model/charts';
import { addSheet, createWorkbook } from '../model/workbook';

import { createSheetsStore } from '../store/store';

import { Engine } from './engine';
import { shiftAnchor } from './sheetParts';

const ANCHOR = {
  from: { row: 5, col: 1, rowOffset: 4, colOffset: 2 },
  to: { row: 10, col: 4, rowOffset: 6, colOffset: 8 },
};

function book() {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.name = 'Budget';
  const other = addSheet(workbook, 'Report');
  const chart: Chart = {
    ...createChart(1, ANCHOR, 'bar', 'clustered', [
      {
        name: { ref: 'Budget!$A$2' },
        categories: { ref: 'Budget!$B$1:$E$1' },
        values: { ref: 'Budget!$B$2:$E$2' },
      },
    ]),
  };
  sheet.charts = [chart];
  other.charts = [{ ...chart, id: 2, anchor: ANCHOR }];
  sheet.conditionalFormats = [
    {
      type: 'expression',
      formula: '$B2>$A$1',
      ranges: [{ top: 1, left: 1, bottom: 3, right: 4 }],
      stopIfTrue: false,
    },
    {
      type: 'cellIs',
      operator: 'greaterThan',
      formula1: 'Report!$A$1',
      ranges: [{ top: 20, left: 0, bottom: 20, right: 0 }],
      stopIfTrue: false,
    },
  ];
  sheet.validations = [
    {
      ranges: [{ top: 1, left: 5, bottom: 3, right: 5 }],
      type: 'list',
      operator: 'between',
      formula1: '$H$1:$H$3',
      allowBlank: true,
      inCellDropdown: true,
      showInputMessage: false,
      showErrorMessage: true,
      errorStyle: 'stop',
    },
  ];
  sheet.autoFilter = {
    range: { top: 0, left: 0, bottom: 3, right: 4 },
    columns: [
      { col: 1, hiddenButton: false },
      { col: 3, hiddenButton: false },
    ],
  };
  return { workbook, sheet, other, engine: new Engine(workbook) };
}

describe('what a sheet keeps beside its cells', () => {
  it('follows rows inserted above it', () => {
    const { sheet, other, engine } = book();
    engine.insertRows(sheet.id, 1, 2);
    const [chart] = sheet.charts ?? [];
    expect(chart?.anchor.from).toMatchObject({ row: 7, rowOffset: 4 });
    expect(chart?.anchor.to).toMatchObject({ row: 12, rowOffset: 6 });
    expect(chart?.series[0]?.values.ref).toBe('Budget!$B$4:$E$4');
    expect(chart?.series[0]?.categories?.ref).toBe('Budget!$B$1:$E$1');
    expect(chart?.series[0]?.name?.ref).toBe('Budget!$A$4');
    // A chart on another sheet reads the cells where they went, and stays put itself.
    expect(other.charts?.[0]?.series[0]?.values.ref).toBe('Budget!$B$4:$E$4');
    expect(other.charts?.[0]?.anchor).toEqual(ANCHOR);
    expect(sheet.conditionalFormats?.[0]?.ranges).toEqual([
      { top: 3, left: 1, bottom: 5, right: 4 },
    ]);
    expect(sheet.conditionalFormats?.[0]).toMatchObject({ formula: '$B4>$A$1' });
    expect(sheet.validations?.[0]?.ranges).toEqual([{ top: 3, left: 5, bottom: 5, right: 5 }]);
    // The list's own range has the new rows inside it, so it grows as a SUM's would.
    expect(sheet.validations?.[0]?.formula1).toBe('$H$1:$H$5');
    expect(sheet.autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 5, right: 4 });
  });

  it('grows and shrinks with rows inside its ranges, and goes when they all do', () => {
    const { sheet, engine } = book();
    engine.deleteRows(sheet.id, 20, 1);
    expect(sheet.conditionalFormats).toHaveLength(1);
    engine.deleteRows(sheet.id, 2, 1);
    expect(sheet.conditionalFormats?.[0]?.ranges).toEqual([
      { top: 1, left: 1, bottom: 2, right: 4 },
    ]);
    expect(sheet.charts?.[0]?.series[0]?.values.ref).toBe('Budget!$B$2:$E$2');
    engine.deleteRows(sheet.id, 1, 2);
    expect(sheet.conditionalFormats).toEqual([]);
    expect(sheet.validations).toEqual([]);
  });

  it('keeps filter columns on their cells as columns come and go', () => {
    const { sheet, engine } = book();
    engine.insertCols(sheet.id, 2, 1);
    expect(sheet.autoFilter?.range.right).toBe(5);
    expect(sheet.autoFilter?.columns.map((column) => column.col)).toEqual([1, 4]);
    engine.deleteCols(sheet.id, 1, 1);
    expect(sheet.autoFilter?.columns.map((column) => column.col)).toEqual([3]);
  });

  it('follows a sheet renamed, and shows #REF! for one deleted', () => {
    const { workbook, sheet, other, engine } = book();
    engine.renameSheet(sheet.id, 'My Budget');
    expect(sheet.charts?.[0]?.series[0]?.values.ref).toBe("'My Budget'!$B$2:$E$2");
    expect(sheet.conditionalFormats?.[1]).toMatchObject({ formula1: 'Report!$A$1' });
    engine.renameSheet(other.id, 'Summary');
    expect(sheet.conditionalFormats?.[1]).toMatchObject({ formula1: 'Summary!$A$1' });
    engine.deleteSheet(sheet.id);
    expect(workbook.sheets[0]?.charts?.[0]?.series[0]?.values.ref).toBe('#REF!');
  });

  it('goes back on undo', () => {
    const { workbook, sheet } = book();
    workbook.pivotCaches = [
      {
        id: 1,
        source: { type: 'range', sheet: 'Budget', range: { top: 0, left: 0, bottom: 3, right: 4 } },
      } as never,
    ];
    const store = createSheetsStore(workbook);
    store
      .getState()
      .transact('Insert rows', (tx) => tx.structure((engine) => engine.insertRows(sheet.id, 1, 2)));
    const cacheSource = () => store.getState().engine.workbook.pivotCaches?.[0]?.source;
    expect(cacheSource()).toMatchObject({ range: { bottom: 5 } });
    store.getState().undo();
    const back = store.getState().engine.workbook.sheets[0];
    expect(back?.conditionalFormats?.[0]?.ranges[0]?.top).toBe(1);
    expect(back?.charts?.[0]?.anchor.from.row).toBe(5);
    expect(back?.charts?.[0]?.series[0]?.values.ref).toBe('Budget!$B$2:$E$2');
    expect(cacheSource()).toMatchObject({ range: { bottom: 3 } });
  });

  it('moves a picture or chart as Format > Properties says', () => {
    const insert = { type: 'insert', sheetId: 1, axis: 'rows', at: 7, count: 3 } as const;
    expect(shiftAnchor(ANCHOR, insert).to.row).toBe(13);
    expect(shiftAnchor(ANCHOR, insert).from.row).toBe(5);
    const oneCell = { ...ANCHOR, editAs: 'oneCell' } as const;
    expect(shiftAnchor(oneCell, insert)).toBe(oneCell);
    const above = { ...insert, at: 1 };
    expect(shiftAnchor(oneCell, above)).toMatchObject({ from: { row: 8 }, to: { row: 13 } });
    const absolute = { ...ANCHOR, editAs: 'absolute' } as const;
    expect(shiftAnchor(absolute, above)).toBe(absolute);
    const cut = { type: 'delete', sheetId: 1, axis: 'rows', at: 4, count: 2 } as const;
    expect(shiftAnchor(ANCHOR, cut).from).toMatchObject({ row: 4, rowOffset: 0 });
    expect(shiftAnchor(ANCHOR, cut).to).toMatchObject({ row: 8, rowOffset: 6 });
  });
});
