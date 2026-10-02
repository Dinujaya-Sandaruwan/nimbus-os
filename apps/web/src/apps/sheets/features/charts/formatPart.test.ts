import { describe, expect, it } from 'vitest';

import {
  hasText,
  paneTitle,
  partFont,
  partShape,
  patchAxis,
  patchLabels,
  patchTitle,
  patchTrendline,
  setPartFont,
  setPartShape,
  shapeKind,
} from './formatPart';
import { POINTS, percent } from './paneFields';
import { testChart } from './testChart';

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

describe('formatPart', () => {
  it('offers fill and border, a line alone, or nothing, by part', () => {
    const { chart } = testChart('clustered-column', SALES);
    expect(shapeKind(chart, { kind: 'chartArea' })).toBe('shape');
    expect(shapeKind(chart, { kind: 'series', series: 0 })).toBe('shape');
    expect(shapeKind(chart, { kind: 'axis', axis: 'value' })).toBe('line');
    expect(shapeKind(chart, { kind: 'title' })).toBe('none');
    const line = testChart('standard-line', SALES).chart;
    expect(shapeKind(line, { kind: 'series', series: 1 })).toBe('line');
  });

  it('sets and clears a series fill, and a single point', () => {
    const { chart } = testChart('clustered-column', SALES);
    const part = { kind: 'series', series: 1 } as const;
    const red = setPartShape(chart, part, { fill: { type: 'solid', color: '#ff0000' } });
    expect(partShape(red, part).fill).toEqual({ type: 'solid', color: '#ff0000' });
    expect(red.series[0]?.format).toBeUndefined();
    expect(setPartShape(red, part, {}).series[1]?.format).toBeUndefined();

    const point = { kind: 'series', series: 0, point: 1 } as const;
    const one = setPartShape(chart, point, { fill: { type: 'none' } });
    expect(one.series[0]?.points).toEqual([{ index: 1, format: { fill: { type: 'none' } } }]);
    expect(setPartShape(one, point, {}).series[0]?.points).toBeUndefined();
  });

  it('writes an axis line and gridlines to the axis', () => {
    const { chart } = testChart('clustered-column', SALES);
    const lined = setPartShape(chart, { kind: 'axis', axis: 'value' }, { line: { none: true } });
    expect(lined.valueAxis.line).toEqual({ none: true });
    const grid = setPartShape(
      chart,
      { kind: 'gridlines', axis: 'value' },
      { line: { color: '#00ff00', width: 1 } },
    );
    expect(partShape(grid, { kind: 'gridlines', axis: 'value' }).line?.color).toBe('#00ff00');
    expect(patchAxis(lined, 'value', { line: undefined }).valueAxis).not.toHaveProperty('line');
  });

  it('patches fonts where a part has text', () => {
    const { chart } = testChart('clustered-column', SALES);
    expect(hasText({ kind: 'legend' })).toBe(true);
    expect(hasText({ kind: 'gridlines', axis: 'value' })).toBe(false);
    const bold = setPartFont(chart, { kind: 'legend' }, { bold: true });
    const big = setPartFont(bold, { kind: 'legend' }, { size: 12 });
    expect(partFont(big, { kind: 'legend' })).toEqual({ bold: true, size: 12 });
    const axisTitle = setPartFont(chart, { kind: 'axisTitle', axis: 'category' }, { italic: true });
    expect(axisTitle.categoryAxis.title?.font).toEqual({ italic: true });
  });

  it('patches titles, labels and trendlines, removing undefined fields', () => {
    const { chart } = testChart('clustered-column', SALES, (c) => ({
      ...c,
      series: c.series.map((s) => ({ ...s, trendlines: [{ type: 'linear' as const }] })),
    }));
    const titled = patchTitle(chart, { kind: 'title' }, { text: 'Sales' });
    expect(titled.title?.text).toBe('Sales');
    expect(patchTitle(titled, { kind: 'title' }, { text: undefined }).title).not.toHaveProperty(
      'text',
    );

    const labels = patchLabels(chart, 0, { showValue: true });
    expect(labels.series[0]?.dataLabels?.showValue).toBe(true);
    expect(patchLabels(labels, 0, { showValue: undefined }).series[0]?.dataLabels).toEqual({});

    const trend = patchTrendline(chart, 1, 0, { displayRSquared: true });
    expect(trend.series[1]?.trendlines?.[0]).toEqual({ type: 'linear', displayRSquared: true });
    expect(patchTrendline(chart, 1, 5, { name: 'x' })).toBe(chart);
  });

  it('titles the pane as Excel does', () => {
    expect(paneTitle({ kind: 'series', series: 0 })).toBe('Format Data Series');
    expect(paneTitle({ kind: 'series', series: 0, point: 2 })).toBe('Format Data Point');
    expect(paneTitle({ kind: 'axis', axis: 'value' })).toBe('Format Axis');
  });

  it('reads typed spin values with or without their units', () => {
    expect(POINTS.format(0.75)).toBe('0.75 pt');
    expect(POINTS.parse('1.5 pt')).toBe(1.5);
    expect(percent(0, 100).parse('30%')).toBe(30);
    expect(percent(0, 100).parse('abc')).toBeNull();
  });
});
