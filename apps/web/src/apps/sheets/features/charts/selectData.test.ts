import { describe, expect, it } from 'vitest';

import {
  addSeries,
  applyDataRange,
  dataRangeText,
  dataText,
  moveSeries,
  readDataText,
  readNameText,
  readRefText,
  setCategories,
} from './selectData';
import { testChart } from './testChart';

const SALES = [
  ['', 'North', 'South', 'East'],
  ['Q1', 10, 4, 1],
  ['Q2', 20, 8, 2],
  ['Q3', 30, 9, 3],
];

describe('Select Data references', () => {
  it('shows the chart data range and reads typed references', () => {
    const { workbook, chart } = testChart('clustered-column', SALES);
    expect(dataRangeText(chart)).toBe('=Sheet1!$A$1:$D$4');
    expect(readRefText(workbook, 'b2:b4', 'Sheet1')).toBe('Sheet1!$B$2:$B$4');
    expect(readRefText(workbook, '=Nope!A1', 'Sheet1')).toBeUndefined();
    expect(readDataText(workbook, '={1,"a",}', 'Sheet1')).toEqual({ literal: [1, 'a', null] });
    expect(dataText({ literal: [1, 'a', null] })).toBe('={1,"a",}');
    expect(readNameText(workbook, '=Sheet1!B1', 'Sheet1')).toEqual({ ref: 'Sheet1!$B$1' });
    expect(readNameText(workbook, 'Revenue', 'Sheet1')).toEqual({ text: 'Revenue' });
  });

  it('rereads the series from a new data range', () => {
    const { workbook, chart } = testChart('clustered-column', SALES);
    const next = applyDataRange(workbook, chart, '=Sheet1!$A$1:$C$4', 'Sheet1');
    expect(next?.series).toHaveLength(2);
    expect(applyDataRange(workbook, chart, 'zz', 'Sheet1')).toBeUndefined();
  });
});

describe('Select Data series edits', () => {
  it('adds with shared labels, moves and relabels series', () => {
    const { chart } = testChart('clustered-column', SALES);
    const added = addSeries(chart, { values: { literal: [1, 2, 3] } });
    expect(added.series[3]?.categories).toEqual(chart.series[0]?.categories);
    const moved = moveSeries(chart, 2, -1);
    expect(moved.series.map((s) => s.name?.ref)).toEqual([
      'Sheet1!$B$1',
      'Sheet1!$D$1',
      'Sheet1!$C$1',
    ]);
    expect(moveSeries(chart, 0, -1)).toBe(chart);
    const labelled = setCategories(chart, { ref: 'Sheet1!$B$2:$B$4' });
    expect(labelled.series.every((s) => s.categories?.ref === 'Sheet1!$B$2:$B$4')).toBe(true);
  });
});
