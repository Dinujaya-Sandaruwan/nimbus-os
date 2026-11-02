import { describe, expect, it } from 'vitest';

import { chartSourceRange, currentRegion, seriesFromRange, seriesPlotBy } from './detectSeries';
import { testSheet } from './testSheet';

const range = (top: number, left: number, bottom: number, right: number) => ({
  top,
  left,
  bottom,
  right,
});

const sales = testSheet([
  ['Region', 'Q1', 'Q2', 'Q3'],
  ['North', 10, 12, 14],
  ['South', 8, 9, 11],
  ['East', 5, 7, 6],
  ['West', 9, 9, 10],
]);

describe('seriesFromRange', () => {
  it('names series from a text header row and takes categories from the first column', () => {
    const { workbook, sheet } = sales;
    const found = seriesFromRange(workbook, sheet, range(0, 0, 4, 3));
    expect(found).toMatchObject({ plotBy: 'columns', headerRow: true, headerCol: true });
    expect(found.categoryKind).toBe('text');
    expect(found.series).toEqual([
      {
        name: { ref: 'Sheet1!$B$1' },
        categories: { ref: 'Sheet1!$A$2:$A$5' },
        values: { ref: 'Sheet1!$B$2:$B$5' },
      },
      {
        name: { ref: 'Sheet1!$C$1' },
        categories: { ref: 'Sheet1!$A$2:$A$5' },
        values: { ref: 'Sheet1!$C$2:$C$5' },
      },
      {
        name: { ref: 'Sheet1!$D$1' },
        categories: { ref: 'Sheet1!$A$2:$A$5' },
        values: { ref: 'Sheet1!$D$2:$D$5' },
      },
    ]);
  });

  it('leaves a column of words out of the series', () => {
    const { workbook, sheet } = testSheet([
      ['Region', 'Rep', 'Units'],
      ['East', 'Ann', 48],
      ['West', 'Bob', 23],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 2));
    expect(found.series.map((s) => s.name?.ref)).toEqual(['Sheet1!$C$1']);
  });

  it('keeps every column when none of them holds a number', () => {
    const { workbook, sheet } = testSheet([
      ['Region', 'Rep', 'Team'],
      ['East', 'Ann', 'Red'],
      ['West', 'Bob', 'Blue'],
    ]);
    expect(seriesFromRange(workbook, sheet, range(0, 0, 2, 2)).series).toHaveLength(2);
  });

  it('runs series along rows when the range is wider than it is tall', () => {
    const { workbook, sheet } = testSheet([
      ['', 'Jan', 'Feb', 'Mar', 'Apr'],
      ['Sales', 1, 2, 3, 4],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 1, 4));
    expect(found.plotBy).toBe('rows');
    expect(found.series).toEqual([
      {
        name: { ref: 'Sheet1!$A$2' },
        categories: { ref: 'Sheet1!$B$1:$E$1' },
        values: { ref: 'Sheet1!$B$2:$E$2' },
      },
    ]);
  });

  it('switches rows and columns on request', () => {
    const { workbook, sheet } = sales;
    const found = seriesFromRange(workbook, sheet, range(0, 0, 4, 3), 'column', 'rows');
    expect(found.series).toHaveLength(4);
    expect(found.series[0]).toEqual({
      name: { ref: 'Sheet1!$A$2' },
      categories: { ref: 'Sheet1!$B$1:$D$1' },
      values: { ref: 'Sheet1!$B$2:$D$2' },
    });
  });

  it('makes a blank corner cell turn numeric headers into labels', () => {
    const { workbook, sheet } = testSheet([
      [null, 2019, 2020],
      [1, 5, 6],
      [2, 7, 8],
      [3, 9, 9],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 3, 2));
    expect(found).toMatchObject({ headerRow: true, headerCol: true, categoryKind: 'number' });
    expect(found.series.map((s) => s.name?.ref)).toEqual(['Sheet1!$B$1', 'Sheet1!$C$1']);
  });

  it('plots a column of years as a series, as Excel does', () => {
    const { workbook, sheet } = testSheet([
      ['Year', 'Sales'],
      [2019, 5],
      [2020, 7],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 1));
    expect(found.headerCol).toBe(false);
    expect(found.series.map((s) => s.values.ref)).toEqual(['Sheet1!$A$2:$A$3', 'Sheet1!$B$2:$B$3']);
  });

  it('takes a first column of dates as a date category axis', () => {
    const { workbook, sheet } = testSheet([
      ['Day', 'Visits'],
      [{ date: 45000 }, 5],
      [{ date: 45001 }, 7],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 1));
    expect(found).toMatchObject({ headerCol: true, categoryKind: 'date' });
    expect(found.series[0]?.categories?.ref).toBe('Sheet1!$A$2:$A$3');
  });

  it('names a single column of numbers by the text above it', () => {
    const { workbook, sheet } = testSheet([['Sales'], [1], [2]]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 0));
    expect(found.series).toEqual([
      { name: { ref: 'Sheet1!$A$1' }, values: { ref: 'Sheet1!$A$2:$A$3' } },
    ]);
  });

  it('grows a single cell to its current region', () => {
    const { workbook, sheet } = sales;
    expect(seriesFromRange(workbook, sheet, range(2, 2, 2, 2)).range).toEqual(range(0, 0, 4, 3));
  });

  it('takes X values from the first column of a scatter chart', () => {
    const { workbook, sheet } = testSheet([
      ['X', 'Y1', 'Y2'],
      [1, 5, 6],
      [2, 7, 8],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 2), 'scatter');
    expect(found.series.map((s) => [s.categories?.ref, s.values.ref])).toEqual([
      ['Sheet1!$A$2:$A$3', 'Sheet1!$B$2:$B$3'],
      ['Sheet1!$A$2:$A$3', 'Sheet1!$C$2:$C$3'],
    ]);
  });

  it('pairs bubble values with the sizes after them', () => {
    const { workbook, sheet } = testSheet([
      ['X', 'Y', 'Size'],
      [1, 5, 6],
      [2, 7, 8],
    ]);
    const found = seriesFromRange(workbook, sheet, range(0, 0, 2, 2), 'bubble');
    expect(found.series).toEqual([
      {
        name: { ref: 'Sheet1!$B$1' },
        categories: { ref: 'Sheet1!$A$2:$A$3' },
        values: { ref: 'Sheet1!$B$2:$B$3' },
        bubbleSizes: { ref: 'Sheet1!$C$2:$C$3' },
      },
    ]);
  });

  it('quotes sheet names that need it', () => {
    const { workbook, sheet } = testSheet([['A'], [1]]);
    sheet.name = 'My Data';
    expect(seriesFromRange(workbook, sheet, range(0, 0, 1, 0)).series[0]?.values.ref).toBe(
      "'My Data'!$A$2",
    );
  });
});

describe('chart source helpers', () => {
  it('find the current region round a cell', () => {
    const { sheet } = testSheet([[1, 2], [3]], { row: 2, col: 2 });
    expect(currentRegion(sheet, 3, 3)).toEqual(range(2, 2, 3, 3));
    expect(currentRegion(sheet, 10, 10)).toEqual(range(10, 10, 10, 10));
  });

  it('recover the block series were read from, and which way they run', () => {
    const { workbook, sheet } = sales;
    const found = seriesFromRange(workbook, sheet, range(0, 0, 4, 3));
    expect(chartSourceRange(found.series)).toEqual({ sheet: 'Sheet1', range: range(0, 0, 4, 3) });
    expect(seriesPlotBy(found.series)).toBe('columns');
    expect(
      chartSourceRange([
        { values: { ref: 'Sheet1!$B$2:$B$5' } },
        { values: { ref: 'Sheet1!$D$2:$D$5' } },
      ]),
    ).toBeNull();
    expect(chartSourceRange([{ values: { literal: [1, 2] } }])).toBeNull();
  });
});
