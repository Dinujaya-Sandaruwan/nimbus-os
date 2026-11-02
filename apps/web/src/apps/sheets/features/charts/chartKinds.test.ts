import { describe, expect, it } from 'vitest';

import { createChart, type ChartSeries } from '../../shared/model/charts';
import { CHART_KINDS, applyKind, chartKind, createChartOfKind, kindOfChart } from './chartKinds';
import { recommendCharts } from './recommend';
import type { ResolvedChart } from './resolve';

const anchor = {
  from: { row: 0, col: 0, rowOffset: 0, colOffset: 0 },
  to: { row: 10, col: 5, rowOffset: 0, colOffset: 0 },
};
const two: ChartSeries[] = [
  { values: { ref: 'Sheet1!$B$2:$B$4' } },
  { values: { ref: 'Sheet1!$C$2:$C$4' } },
];
const kind = (id: string) => {
  const found = chartKind(id);
  if (!found) throw new Error(id);
  return found;
};

describe('chart kinds', () => {
  it('lists every subtype once', () => {
    const ids = CHART_KINDS.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(kind('percentStacked-bar').label).toBe('100% Stacked Bar');
    expect(kind('standard-line-markers').label).toBe('Line with Markers');
  });

  it('recognises the subtype a chart is drawn as', () => {
    const chart = createChartOfKind(1, anchor, kind('stacked-line-markers'), two);
    expect(chart).toMatchObject({ type: 'line', grouping: 'stacked', markers: true });
    expect(kindOfChart(chart)?.id).toBe('stacked-line-markers');
    expect(kindOfChart(applyKind(chart, kind('scatterSmooth')))?.id).toBe('scatterSmooth');
  });

  it('turns the later series of a combo into lines on the secondary axis', () => {
    const chart = applyKind(
      createChart(1, anchor, 'column', 'clustered', two),
      kind('comboColumnLineSecondary'),
    );
    expect(chart.series.map((s) => [s.type, s.secondary])).toEqual([
      [undefined, undefined],
      ['line', true],
    ]);
    expect(chart.secondaryValueAxis).toBeDefined();
    expect(kindOfChart(chart)?.id).toBe('comboColumnLineSecondary');
    const back = applyKind(chart, kind('clustered-column'));
    expect(back.series.every((s) => !s.type && !s.secondary)).toBe(true);
    expect(back.secondaryValueAxis).toBeUndefined();
  });

  it('gives X Y charts a value axis along the bottom, and back', () => {
    const chart = createChart(1, anchor, 'column', 'clustered', two);
    const xy = applyKind(chart, kind('scatter'));
    expect(xy.categoryAxis.majorGridlines).toBe(true);
    expect(applyKind(xy, kind('clustered-column')).categoryAxis.majorGridlines).toBe(false);
  });

  it('shows a legend on a pie made from a one-series chart', () => {
    const chart = createChart(1, anchor, 'column', 'clustered', two.slice(0, 1));
    expect(chart.legend).toBeNull();
    expect(applyKind(chart, kind('pie')).legend).toEqual({ position: 'bottom' });
  });
});

const resolved = (values: (number | null)[][], categories: string[], dates = false) =>
  ({
    series: values.map((v, i) => ({
      name: `S${String(i)}`,
      values: v,
      categories,
      xValues: categories.map((_, j) => j + 1),
      formatCode: 'General',
      categoryFormat: 'General',
    })),
    categories,
    dateCategories: dates,
    date1904: false,
  }) satisfies ResolvedChart;

const layout = {
  plotBy: 'columns',
  headerRow: true,
  headerCol: true,
  categoryKind: 'text',
} as const;

describe('recommendCharts', () => {
  it('suggests columns then a pie for one series of parts', () => {
    const ids = recommendCharts(layout, resolved([[1, 2, 3]], ['a', 'b', 'c'])).map((k) => k.id);
    expect(ids.slice(0, 2)).toEqual(['clustered-column', 'pie']);
  });

  it('leads with a line for dates', () => {
    const ids = recommendCharts(
      { ...layout, categoryKind: 'date' },
      resolved([[1, 2]], ['1/1', '1/2'], true),
    ).map((k) => k.id);
    expect(ids[0]).toBe('standard-line');
  });

  it('suggests a combo for series of very different sizes', () => {
    const ids = recommendCharts(
      layout,
      resolved(
        [
          [1000, 2000],
          [1, 2],
        ],
        ['a', 'b'],
      ),
    ).map((k) => k.id);
    expect(ids[0]).toBe('comboColumnLineSecondary');
    expect(ids).not.toContain('pie');
  });

  it('suggests bars for long labels and scatter for numbers on both axes', () => {
    const long = recommendCharts(
      layout,
      resolved([[1, 2]], ['A rather long label', 'Another long one']),
    );
    expect(long[0]?.id).toBe('clustered-bar');
    const xy = recommendCharts(
      { ...layout, headerRow: false, categoryKind: 'number' },
      resolved([[1, 2]], ['1', '2']),
    );
    expect(xy[0]?.id).toBe('scatter');
  });
});
