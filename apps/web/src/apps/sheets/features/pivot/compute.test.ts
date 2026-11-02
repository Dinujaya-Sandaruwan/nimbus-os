import { describe, expect, it } from 'vitest';

import { VALUES_FIELD, createPivotField } from '../../shared/model/pivot';
import { computePivot } from './compute';
import { grid, salesCache, salesTable, sumOf } from './testData';

const fieldsWith = (layout: 'compact' | 'outline' | 'tabular') =>
  Array.from({ length: 5 }, () => createPivotField(layout));

describe('computePivot', () => {
  it('lays out one row field in compact form with a grand total', () => {
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] }),
    );
    expect(render.range).toEqual({ top: 2, left: 0, bottom: 6, right: 1 });
    expect(grid(render)).toEqual([
      ['Row Labels', 'Sum of Sales'],
      ['East', 30],
      ['North', 40],
      ['West', 35],
      ['Grand Total', 105],
    ]);
  });

  it('nests a second row field, subtotals on the parent row, indented', () => {
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0, 1], data: [sumOf(3, 'Sum of Sales')] }),
    );
    expect(grid(render)).toEqual([
      ['Row Labels', 'Sum of Sales'],
      ['East', 30],
      ['A', 10],
      ['B', 20],
      ['North', 40],
      ['B', 40],
      ['West', 35],
      ['A', 35],
      ['Grand Total', 105],
    ]);
    const east = render.cells.find((c) => c.value === 'East');
    expect(east?.button).toBe('collapse');
    expect(render.cells.find((c) => c.row === 4 && c.col === 0)?.indent).toBe(1);
  });

  it('crosses rows with columns, the value field’s name in the corner', () => {
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0], cols: [1], data: [sumOf(3, 'Sum of Sales')] }),
    );
    expect(grid(render)).toEqual([
      ['Sum of Sales', 'Column Labels', null, null],
      ['Row Labels', 'A', 'B', 'Grand Total'],
      ['East', 10, 20, 30],
      ['North', null, 40, 40],
      ['West', 35, null, 35],
      ['Grand Total', 45, 60, 105],
    ]);
    expect(render.headerRows).toBe(2);
  });

  it('puts several value fields side by side, and the Values field on rows', () => {
    const data = [sumOf(3, 'Sum of Sales'), sumOf(4, 'Sum of Qty')];
    const across = computePivot(
      salesCache(),
      salesTable({ rows: [0], cols: [VALUES_FIELD], data }),
    );
    expect(grid(across)).toEqual([
      ['Row Labels', 'Sum of Sales', 'Sum of Qty'],
      ['East', 30, 3],
      ['North', 40, 4],
      ['West', 35, 4],
      ['Grand Total', 105, 11],
    ]);
    const down = computePivot(salesCache(), salesTable({ rows: [0, VALUES_FIELD], data }));
    expect(grid(down).slice(0, 4)).toEqual([
      ['Row Labels', null],
      ['East', null],
      ['Sum of Sales', 30],
      ['Sum of Qty', 3],
    ]);
    expect(grid(down).slice(-2)).toEqual([
      ['Total Sum of Sales', 105],
      ['Total Sum of Qty', 11],
    ]);
  });

  it('lays out tabular form with subtotals below and field names as captions', () => {
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0, 1], data: [sumOf(3, 'Sum of Sales')], fields: fieldsWith('tabular') }),
    );
    expect(grid(render)).toEqual([
      ['Region', 'Product', 'Sum of Sales'],
      ['East', 'A', 10],
      [null, 'B', 20],
      ['East Total', null, 30],
      ['North', 'B', 40],
      ['North Total', null, 40],
      ['West', 'A', 35],
      ['West Total', null, 35],
      ['Grand Total', null, 105],
    ]);
  });

  it('lays out outline form, repeating labels and adding blank rows when asked', () => {
    const fields = fieldsWith('outline');
    fields[0] = { ...fields[0]!, repeatLabels: true, blankRow: true, subtotalTop: false };
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0, 1], data: [sumOf(3, 'Sum of Sales')], fields, colGrandTotals: false }),
    );
    expect(grid(render).slice(0, 6)).toEqual([
      ['Region', 'Product', 'Sum of Sales'],
      ['East', null, null],
      ['East', 'A', 10],
      ['East', 'B', 20],
      ['East Total', null, 30],
      [null, null, null],
    ]);
    expect(render.lines.at(-1)?.kind).toBe('blank');
  });

  it('shows a collapsed item’s totals with an expand button', () => {
    const fields = fieldsWith('compact');
    fields[0] = { ...fields[0]!, collapsed: ['east'] };
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0, 1], data: [sumOf(3, 'Sum of Sales')], fields }),
    );
    expect(grid(render).slice(1, 4)).toEqual([
      ['East', 30],
      ['North', 40],
      ['B', 40],
    ]);
    expect(render.cells.find((c) => c.value === 'East')?.button).toBe('expand');
  });

  it('uses custom subtotal functions and switches totals off', () => {
    const fields = fieldsWith('compact');
    fields[0] = { ...fields[0]!, subtotals: ['count', 'max'] };
    const render = computePivot(
      salesCache(),
      salesTable({
        rows: [0, 1],
        data: [sumOf(3, 'Sum of Sales')],
        fields,
        colGrandTotals: false,
      }),
    );
    expect(grid(render).slice(1, 6)).toEqual([
      ['East', null],
      ['A', 10],
      ['B', 20],
      ['East Count', 2],
      ['East Max', 20],
    ]);
    expect(grid(render).at(-1)?.[0]).toBe('West Max');
  });

  it('filters by hidden items, labels, Top 10 and the filter area', () => {
    const fields = fieldsWith('compact');
    fields[1] = { ...fields[1]!, pageItem: 'a' };
    const render = computePivot(
      salesCache(),
      salesTable({ rows: [0], pages: [1], data: [sumOf(3, 'Sum of Sales')], fields }),
    );
    expect(grid(render, true)).toEqual([
      ['Product', 'A'],
      [null, null],
      ['Row Labels', 'Sum of Sales'],
      ['East', 10],
      ['West', 35],
      ['Grand Total', 45],
    ]);

    const hidden = fieldsWith('compact');
    hidden[0] = { ...hidden[0]!, hidden: ['North'] };
    const top1 = computePivot(
      salesCache(),
      salesTable({
        rows: [0],
        data: [sumOf(3, 'Sum of Sales')],
        fields: hidden,
        filters: [{ field: 0, type: 'count', value1: 1, dataField: 0, top: true }],
      }),
    );
    expect(grid(top1).slice(1)).toEqual([
      ['West', 35],
      ['Grand Total', 35],
    ]);

    const labels = computePivot(
      salesCache(),
      salesTable({
        rows: [0],
        data: [sumOf(3, 'Sum of Sales')],
        filters: [{ field: 0, type: 'captionBeginsWith', value1: 'n' }],
      }),
    );
    expect(grid(labels).slice(1)).toEqual([
      ['North', 40],
      ['Grand Total', 40],
    ]);
  });

  it('moves the table down to make room for filter fields', () => {
    const table = salesTable({ rows: [0], pages: [1, 2], data: [sumOf(3, 'Sum of Sales')] });
    const render = computePivot(salesCache(), table);
    expect(render.location).toEqual({ row: 3, col: 0 });
    expect(render.pageRange).toEqual({ top: 0, left: 0, bottom: 1, right: 1 });
    expect(grid(render, true).slice(0, 2)).toEqual([
      ['Product', '(All)'],
      ['Month', '(All)'],
    ]);
  });

  it('sorts descending and by a value field', () => {
    const fields = fieldsWith('compact');
    fields[0] = { ...fields[0]!, sort: 'descending' };
    const desc = computePivot(
      salesCache(),
      salesTable({ rows: [0], data: [sumOf(3, 'S')], fields }),
    );
    expect(
      grid(desc)
        .slice(1, 4)
        .map((r) => r[0]),
    ).toEqual(['West', 'North', 'East']);
    fields[0] = { ...fields[0], sort: 'ascending', sortBy: 0 };
    const byValue = computePivot(
      salesCache(),
      salesTable({ rows: [0], data: [sumOf(3, 'S')], fields }),
    );
    expect(
      grid(byValue)
        .slice(1, 4)
        .map((r) => r[0]),
    ).toEqual(['East', 'West', 'North']);
  });

  it('shows values as percentages, running totals, ranks and differences', () => {
    const run = (showAs: Parameters<typeof sumOf>[2]) =>
      grid(
        computePivot(salesCache(), salesTable({ rows: [2], data: [sumOf(3, 'S', showAs)] })),
      ).slice(1);
    expect(run({ showAs: 'percentOfTotal' }).map((r) => r[1])).toEqual([
      40 / 105,
      25 / 105,
      40 / 105,
      1,
    ]);
    expect(run({ showAs: 'runTotal', baseField: 2 }).map((r) => r[1])).toEqual([40, 65, 105, null]);
    expect(run({ showAs: 'rankDescending', baseField: 2 }).map((r) => r[1])).toEqual([
      1,
      3,
      1,
      null,
    ]);
    expect(
      run({ showAs: 'difference', baseField: 2, baseItem: { type: 'previous' } }).map((r) => r[1]),
    ).toEqual([null, -15, 15, null]);
    expect(
      run({ showAs: 'percent', baseField: 2, baseItem: { type: 'item', value: 1 } }).map(
        (r) => r[1],
      ),
    ).toEqual([1, 25 / 40, 1, null]);
    expect(run({ showAs: 'runTotal', baseField: 0 })[0]?.[1]).toEqual({ error: '#N/A' });
    const pct = computePivot(
      salesCache(),
      salesTable({ rows: [2], data: [sumOf(3, 'S', { showAs: 'percentOfTotal' })] }),
    );
    expect(pct.cells.find((c) => c.kind === 'value')?.numFmt).toBe('0.00%');
  });

  it('shows % of parent and column totals across both axes', () => {
    const render = computePivot(
      salesCache(),
      salesTable({
        rows: [0, 1],
        cols: [2],
        data: [sumOf(3, 'S', { showAs: 'percentOfParentRow' })],
      }),
    );
    const westA = render.cells.find(
      (c) =>
        c.kind === 'value' &&
        c.rowPath?.length === 2 &&
        c.rowPath[0]?.value === 'West' &&
        c.colTotal === 'grand',
    );
    expect(westA?.value).toBe(1);
    const eastTotal = render.cells.find(
      (c) =>
        c.kind === 'value' &&
        c.rowPath?.length === 1 &&
        c.rowPath[0]?.value === 'East' &&
        c.colTotal === 'grand',
    );
    expect(eastTotal?.value).toBeCloseTo(30 / 105);
  });

  it('marks an empty PivotTable', () => {
    expect(computePivot(salesCache(), salesTable()).empty).toBe(true);
  });
});
