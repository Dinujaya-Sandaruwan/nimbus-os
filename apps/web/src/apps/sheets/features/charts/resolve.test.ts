import { describe, expect, it } from 'vitest';

import { createChart } from '../../shared/model/charts';
import { seriesFromRange } from './detectSeries';
import { resolveChart, resolveSeries, seriesName } from './resolve';
import { testSheet } from './testSheet';

const anchor = {
  from: { row: 0, col: 0, rowOffset: 0, colOffset: 0 },
  to: { row: 10, col: 5, rowOffset: 0, colOffset: 0 },
};

describe('resolveChart', () => {
  it('reads names, labels and values through the series references', () => {
    const { workbook, sheet } = testSheet([
      ['Region', 'Sales'],
      ['North', 10],
      ['South', null],
      ['East', 'n/a'],
    ]);
    const { series } = seriesFromRange(workbook, sheet, { top: 0, left: 0, bottom: 3, right: 1 });
    const data = resolveChart(workbook, createChart(1, anchor, 'column', 'clustered', series));
    expect(data.categories).toEqual(['North', 'South', 'East']);
    expect(data.series[0]).toMatchObject({ name: 'Sales', values: [10, null, 0] });
    expect(data.dateCategories).toBe(false);
  });

  it('formats date categories and marks them for a date axis', () => {
    const { workbook, sheet } = testSheet([
      ['Day', 'Visits'],
      [{ date: 45292 }, 5],
      [{ date: 45293 }, 7],
    ]);
    const { series } = seriesFromRange(workbook, sheet, { top: 0, left: 0, bottom: 2, right: 1 });
    const data = resolveChart(workbook, createChart(1, anchor, 'line', 'standard', series));
    expect(data.categories).toEqual(['1/1/2024', '1/2/2024']);
    expect(data.series[0]?.xValues).toEqual([45292, 45293]);
    expect(data.dateCategories).toBe(true);
  });

  it('skips hidden rows unless the chart plots them', () => {
    const { workbook, sheet } = testSheet([[1], [2], [3]]);
    sheet.hiddenRows.add(1);
    const chart = createChart(1, anchor, 'column', 'clustered', [
      { values: { ref: 'Sheet1!$A$1:$A$3' } },
    ]);
    expect(resolveChart(workbook, chart).series[0]?.values).toEqual([1, 3]);
    expect(resolveChart(workbook, { ...chart, plotVisibleOnly: false }).series[0]?.values).toEqual([
      1, 2, 3,
    ]);
    expect(resolveChart(workbook, chart).categories).toEqual(['1', '2']);
  });

  it('reads unions and falls back to literals and cached values', () => {
    const { workbook } = testSheet([[1], [2], [3]]);
    const union = resolveSeries(workbook, { values: { ref: '(Sheet1!$A$1,Sheet1!$A$3)' } }, 0);
    expect(union.values).toEqual([1, 3]);
    const cached = resolveSeries(
      workbook,
      { values: { ref: 'Gone!$A$1:$A$2', literal: [4, 5], formatCode: '0.0' } },
      1,
    );
    expect(cached).toMatchObject({ name: 'Series2', values: [4, 5], formatCode: '0.0' });
  });

  it('reads a linked title from its cell', () => {
    const { workbook, sheet } = testSheet([
      ['Region', 'Sales'],
      ['North', 10],
    ]);
    const { series } = seriesFromRange(workbook, sheet, { top: 0, left: 0, bottom: 1, right: 1 });
    const chart = createChart(1, anchor, 'column', 'clustered', series);
    chart.title = { ref: 'Sheet1!$A$1' };
    expect(resolveChart(workbook, chart).title).toBe('Region');
  });
});

describe('seriesName', () => {
  it('prefers the cell, then the typed text, then the series number', () => {
    const { workbook } = testSheet([['Sales']]);
    expect(seriesName(workbook, { ref: 'Sheet1!$A$1' }, 0)).toBe('Sales');
    expect(seriesName(workbook, { text: 'Typed' }, 0)).toBe('Typed');
    expect(seriesName(workbook, undefined, 2)).toBe('Series3');
  });
});
