import { describe, expect, it } from 'vitest';

import type { ChartElement } from '../../shared/model/types';

import { addRow, addSeries, applyData, dataOf, removeRow, removeSeries } from './dataTable';

const chart: ChartElement = {
  id: 'c',
  kind: 'chart',
  name: 'Chart',
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  chartType: 'column',
  legend: 'b',
  categories: ['A', 'B'],
  series: [{ name: 'S', values: [1, 2] }],
};

describe('chart data', () => {
  it('survives a trip through the grid unchanged', () => {
    expect(applyData(chart, dataOf(chart))).toEqual(chart);
  });

  it('keeps rows and series in step', () => {
    const data = addSeries(addRow(dataOf(chart)));
    expect(data.categories).toHaveLength(3);
    expect(data.series).toHaveLength(2);
    for (const series of data.series) expect(series.values).toHaveLength(3);
    const less = removeSeries(removeRow(data, 0), 0);
    expect(less.categories).toEqual(['B', 'Category 3']);
    expect(less.series).toHaveLength(1);
  });

  it('never removes the last row or series', () => {
    const one = removeRow(removeRow(dataOf(chart), 0), 0);
    expect(one.categories).toHaveLength(1);
    expect(removeSeries(dataOf(chart), 0).series).toHaveLength(1);
  });

  it('reads thousands separators and treats junk as nothing', () => {
    const data = dataOf(chart);
    const first = data.series[0];
    if (!first) throw new Error('no series');
    first.values = ['1,200.5', 'n/a'];
    expect(applyData(chart, data).series[0]?.values).toEqual([1200.5, 0]);
  });
});
