import { describe, expect, it } from 'vitest';

import { chartElements, nextSelection, partName, partWithin } from './selection';
import { testChart } from './testChart';

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
];

describe('chart selection', () => {
  it('selects a series, then a point on a second click', () => {
    const point = { kind: 'series', series: 1, point: 0 } as const;
    const series = nextSelection(null, point);
    expect(series).toEqual({ kind: 'series', series: 1 });
    expect(nextSelection(series, point)).toEqual(point);
    // A click on another series selects that whole series.
    expect(nextSelection(series, { kind: 'series', series: 0, point: 0 })).toEqual({
      kind: 'series',
      series: 0,
    });
    expect(nextSelection(series, { kind: 'title' })).toEqual({ kind: 'title' });
  });

  it('treats a series as holding its points', () => {
    expect(partWithin({ kind: 'series', series: 0, point: 2 }, { kind: 'series', series: 0 })).toBe(
      true,
    );
    expect(partWithin({ kind: 'series', series: 1 }, { kind: 'series', series: 0 })).toBe(false);
  });

  it('names parts as Excel lists them', () => {
    const { chart, data } = testChart('clustered-column', SALES);
    expect(partName(chart, data, { kind: 'series', series: 0, point: 1 })).toBe(
      'Series "North" Point "Q2"',
    );
    expect(chartElements(chart, data).map((e) => e.name)).toEqual([
      'Chart Area',
      'Chart Title',
      'Horizontal (Category) Axis',
      'Legend',
      'Plot Area',
      'Series "North"',
      'Series "South"',
      'Vertical (Value) Axis',
      'Vertical (Value) Axis Major Gridlines',
    ]);
  });
});
