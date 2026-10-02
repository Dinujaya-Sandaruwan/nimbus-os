import { describe, expect, it } from 'vitest';
import { Engine } from '../../shared/engine/engine';
import { cellError } from '../../shared/model/values';
import { createWorkbook } from '../../shared/model/workbook';
import { computePivot } from './compute';
import { drillThrough, getPivotData, pivotAt, pivotDataSource } from './query';
import { salesCache, salesTable, sumOf } from './testData';

const REF = cellError('#REF!');

describe('getPivotData', () => {
  const cache = salesCache();
  const table = salesTable({ rows: [0], cols: [1], data: [sumOf(3, 'Sum of Sales')] });
  const render = computePivot(cache, table);
  const get = (name: string, ...pairs: [string, string | number][]) =>
    getPivotData(
      cache,
      table,
      render,
      name,
      pairs.map(([field, item]) => ({ field, item })),
    );

  it('reads values, subtotals and the grand total by their items', () => {
    expect(get('Sum of Sales', ['Region', 'West'], ['Product', 'A'])).toBe(35);
    expect(get('sales', ['region', 'east'])).toBe(30);
    expect(get('Sum of Sales', ['Product', 'B'])).toBe(60);
    expect(get('Sum of Sales')).toBe(105);
  });

  it('is #REF! for items, fields or value fields the table doesn’t show', () => {
    expect(get('Sum of Sales', ['Region', 'South'])).toEqual(REF);
    expect(get('Sum of Qty')).toEqual(REF);
    expect(get('Sum of Sales', ['Month', 1])).toEqual(REF);
    const noTotals = { ...table, colGrandTotals: false };
    expect(
      getPivotData(cache, noTotals, computePivot(cache, noTotals), 'Sum of Sales', []),
    ).toEqual(REF);
  });

  it('answers the engine through pivotDataSource', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    sheet.pivotTables = [table];
    workbook.pivotCaches = [cache];
    expect(pivotAt(workbook, sheet.id, 2, 0)?.table).toBe(table);
    expect(pivotAt(workbook, sheet.id, 30, 0)).toBeUndefined();
    const engine = new Engine(workbook, { pivotData: pivotDataSource(() => workbook) });
    engine.setCell(sheet.id, 0, 9, {
      formula: 'GETPIVOTDATA("Sum of Sales",$A$3,"Region","North")',
    });
    engine.setCell(sheet.id, 1, 9, { formula: 'GETPIVOTDATA("Sum of Sales",$Z$99)' });
    expect(engine.getValue(sheet.id, 0, 9)).toBe(40);
    expect(engine.getValue(sheet.id, 1, 9)).toEqual(REF);
  });
});

describe('drillThrough', () => {
  it('lists the source records behind a value cell', () => {
    const cache = salesCache();
    const table = salesTable({ rows: [0], cols: [1], data: [sumOf(3, 'Sum of Sales')] });
    const render = computePivot(cache, table);
    const westA = render.cells.find((c) => c.kind === 'value' && c.value === 35);
    if (!westA) throw new Error('no West/A cell');
    const detail = drillThrough(cache, table, westA);
    expect(detail.header).toEqual(['Region', 'Product', 'Month', 'Sales', 'Qty']);
    expect(detail.rows).toEqual([
      ['West', 'A', 1, 30, 3],
      ['West', 'A', 2, 5, 1],
    ]);
    expect(drillThrough(cache, table, {}).rows).toHaveLength(5);
  });
});
