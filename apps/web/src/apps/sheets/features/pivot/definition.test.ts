import { describe, expect, it } from 'vitest';
import { VALUES_FIELD } from '../../shared/model/pivot';
import { computePivot } from './compute';
import {
  addField,
  applyRecommendation,
  moveField,
  newPivot,
  recommendPivots,
  refreshPivot,
  removeField,
  setDataField,
  toggleField,
  uniqueDataName,
} from './definition';
import { groupField } from './group';
import { grid, salesCache, salesTable, workbookWith } from './testData';

describe('PivotTable fields', () => {
  const cache = salesCache();

  it('ticks text fields into Rows and number fields into Values', () => {
    let table = toggleField(cache, salesTable(), 0, true);
    table = toggleField(cache, table, 3, true);
    expect(table.rows).toEqual([0]);
    expect(table.data).toEqual([{ field: 3, name: 'Sum of Sales', fn: 'sum', showAs: 'normal' }]);
    table = toggleField(cache, table, 3, false);
    expect(table.data).toEqual([]);
  });

  it('names repeated value fields uniquely and puts Values in the columns', () => {
    let table = addField(cache, salesTable({ rows: [0] }), 3, 'data');
    table = addField(cache, table, 3, 'data');
    table = addField(cache, table, 1, 'data');
    expect(table.data.map((d) => d.name)).toEqual([
      'Sum of Sales',
      'Sum of Sales2',
      'Count of Product',
    ]);
    expect(table.cols).toEqual([VALUES_FIELD]);
    expect(uniqueDataName(table, 'sum of sales')).toBe('sum of sales3');
    table = removeField(table, { area: 'data', index: 0 });
    table = removeField(table, { area: 'data', index: 0 });
    expect(table.cols).toEqual([]);
  });

  it('moves fields between areas, keeping each in one of Filters, Columns and Rows', () => {
    let table = salesTable({ rows: [0, 1] });
    table = addField(cache, table, 1, 'cols');
    expect(table.rows).toEqual([0]);
    expect(table.cols).toEqual([1]);
    table = moveField(cache, table, { area: 'cols', index: 0 }, { area: 'rows', index: 0 });
    expect(table.rows).toEqual([1, 0]);
    table = moveField(cache, table, { area: 'rows', index: 1 }, { area: 'data', index: 0 });
    expect(table.rows).toEqual([1]);
    expect(table.data[0]?.name).toBe('Count of Region');
    table = moveField(cache, table, { area: 'data', index: 0 }, { area: 'pages', index: 0 });
    expect(table.pages).toEqual([0]);
    expect(table.data).toEqual([]);
  });

  it('renames a value field with its function only while it has its automatic name', () => {
    let table = addField(cache, salesTable(), 3, 'data');
    table = setDataField(cache, table, 0, { fn: 'average' });
    expect(table.data[0]?.name).toBe('Average of Sales');
    table = setDataField(cache, table, 0, { name: 'Mean' });
    table = setDataField(cache, table, 0, { fn: 'max' });
    expect(table.data[0]).toMatchObject({ name: 'Mean', fn: 'max' });
  });
});

describe('newPivot and refreshPivot', () => {
  const rows = [
    ['Region', 'Sales'],
    ['East', 10],
    ['West', 20],
    ['East', 5],
  ];

  it('builds a table over a range and refreshes it from changed cells', () => {
    const workbook = workbookWith(rows);
    const source = {
      type: 'range' as const,
      sheet: 'Sheet1',
      range: { top: 0, left: 0, bottom: 3, right: 1 },
    };
    const made = newPivot(workbook, source, { row: 0, col: 4 }, 'PivotTable1', 1);
    let table = toggleField(made.cache, made.table, 0, true);
    table = toggleField(made.cache, table, 1, true);
    expect(grid(computePivot(made.cache, table))).toEqual([
      ['Row Labels', 'Sum of Sales'],
      ['East', 15],
      ['West', 20],
      ['Grand Total', 35],
    ]);
    // Columns swapped and a value changed: fields follow their names.
    const changed = workbookWith([
      ['Sales', 'Region'],
      [11, 'East'],
      [20, 'West'],
      [5, 'East'],
    ]);
    const refreshed = refreshPivot(changed, made.cache, [table]);
    const [after] = refreshed.tables;
    if (!after) throw new Error('no table');
    expect(after.rows).toEqual([1]);
    expect(after.data[0]).toMatchObject({ field: 0, name: 'Sum of Sales' });
    expect(grid(computePivot(refreshed.cache, after))[1]).toEqual(['East', 16]);
  });

  it('keeps grouped fields through a refresh', () => {
    const workbook = workbookWith([['Score'], [1], [12], [25]]);
    const source = {
      type: 'range' as const,
      sheet: 'Sheet1',
      range: { top: 0, left: 0, bottom: 3, right: 0 },
    };
    const made = newPivot(workbook, source, { row: 0, col: 4 }, 'PivotTable1', 1);
    const table = { ...made.table, rows: [0] };
    const grouped = groupField(made.cache, [table], 0, {
      type: 'number',
      start: 0,
      end: 30,
      interval: 10,
      autoStart: false,
      autoEnd: true,
    });
    const refreshed = refreshPivot(workbook, grouped.cache, grouped.tables);
    expect(refreshed.cache.fields[0]?.group).toMatchObject({ base: 0, by: 'range', end: 25 });
  });
});

describe('recommendPivots', () => {
  it('suggests sums by each category, a two-way table and counts', () => {
    const recs = recommendPivots(salesCache());
    expect(recs[0]?.title).toBe('Sum of Month by Product');
    expect(recs.map((r) => r.title)).toContain('Sum of Sales by Region');
    expect(recs.map((r) => r.title)).toContain('Count of Region by Region');
    const table = applyRecommendation(
      salesTable(),
      recs[0] ?? { title: '', rows: [], cols: [], data: [] },
    );
    expect(table.rows).toEqual([1]);
  });
});
