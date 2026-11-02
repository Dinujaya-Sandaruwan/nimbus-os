import { describe, expect, it } from 'vitest';

import { createChart, type Chart } from '../../shared/model/charts';
import { seriesFromRange } from './detectSeries';
import {
  QUICK_LAYOUTS,
  applyChartStyle,
  applyColorScheme,
  applyQuickLayout,
  axisLabel,
  canSwitchRowColumn,
  chartElementsFor,
  deletePart,
  hasElement,
  setElement,
  switchRowColumn,
} from './editChart';
import { testSheet } from './testSheet';

const anchor = {
  from: { row: 0, col: 0, rowOffset: 0, colOffset: 0 },
  to: { row: 10, col: 5, rowOffset: 0, colOffset: 0 },
};
const { workbook, sheet } = testSheet([
  ['Region', 'Q1', 'Q2', 'Q3'],
  ['North', 10, 12, 14],
  ['South', 8, 9, 11],
  ['East', 5, 7, 6],
  ['West', 9, 9, 10],
]);
const table = { top: 0, left: 0, bottom: 4, right: 3 };
const chart = (): Chart =>
  createChart(1, anchor, 'column', 'clustered', seriesFromRange(workbook, sheet, table).series);

describe('chart elements', () => {
  it('lists what the fly-out offers for the chart type', () => {
    expect(chartElementsFor(chart())).toContain('trendline');
    expect(chartElementsFor({ ...chart(), type: 'pie' })).toEqual([
      'chartTitle',
      'dataLabels',
      'legend',
    ]);
  });

  it('turns axis titles, labels, gridlines and the legend on and off', () => {
    let next = setElement(chart(), 'axisTitles', true, 'value');
    expect(next.valueAxis.title).toEqual({ text: 'Axis Title' });
    expect(next.categoryAxis.title).toBeUndefined();
    next = setElement(next, 'dataLabels', true);
    expect(next.dataLabels).toEqual({ showValue: true, position: 'outsideEnd' });
    expect(hasElement(next, 'dataLabels')).toBe(true);
    next = setElement(next, 'gridlines', false);
    expect(hasElement(next, 'gridlines')).toBe(false);
    next = setElement(next, 'legend', true, 'right');
    expect(next.legend).toEqual({ position: 'right' });
    expect(hasElement(setElement(next, 'legend', false), 'legend')).toBe(false);
    expect('dataLabels' in setElement(next, 'dataLabels', false)).toBe(false);
  });

  it('adds a trendline to the first series and clears them all', () => {
    const next = setElement(chart(), 'trendline', true, 'movingAverage');
    expect(next.series[0]?.trendlines).toEqual([{ type: 'movingAverage', period: 2 }]);
    expect(hasElement(setElement(next, 'trendline', false), 'trendline')).toBe(false);
  });

  it('names axes by where they are drawn', () => {
    expect(axisLabel(chart(), 'category')).toBe('Primary Horizontal');
    expect(axisLabel({ ...chart(), type: 'bar' }, 'category')).toBe('Primary Vertical');
  });
});

describe('quick layouts and styles', () => {
  it('sets the elements a quick layout calls for', () => {
    const quick = QUICK_LAYOUTS.find((q) => q.id === 2);
    if (!quick) throw new Error('layout 2');
    const next = applyQuickLayout(chart(), quick);
    expect(next.legend).toEqual({ position: 'top' });
    expect(next.valueAxis).toMatchObject({ visible: false, majorGridlines: false });
    expect(next.dataLabels?.position).toBe('outsideEnd');
  });

  it('resets hand-made formats when a style or palette is applied', () => {
    const formatted: Chart = {
      ...chart(),
      chartArea: { fill: { type: 'solid', color: '#ff0000' } },
      series: chart().series.map((s) => ({ ...s, format: { fill: { type: 'none' } } })),
    };
    const styled = applyChartStyle(formatted, 2);
    expect(styled.style).toBe(2);
    expect(styled.chartArea).toBeUndefined();
    expect(styled.series.every((s) => !s.format)).toBe(true);
    expect(styled.valueAxis.visible).toBe(false);
    expect(styled.dataLabels?.showValue).toBe(true);
    const coloured = applyColorScheme(formatted, 'colorful3');
    expect(coloured.colors).toBe('colorful3');
    expect(coloured.series.every((s) => !s.format)).toBe(true);
  });
});

describe('switchRowColumn', () => {
  it('reads the same block the other way, keeping series formats by position', () => {
    const start = chart();
    start.series[0] = { ...start.series[0], values: start.series[0]?.values ?? {}, smooth: true };
    expect(canSwitchRowColumn(workbook, start)).toBe(true);
    const switched = switchRowColumn(workbook, start);
    expect(switched.series).toHaveLength(4);
    expect(switched.series[0]).toMatchObject({
      name: { ref: 'Sheet1!$A$2' },
      values: { ref: 'Sheet1!$B$2:$D$2' },
      smooth: true,
    });
    expect(switchRowColumn(workbook, switched).series).toHaveLength(3);
  });

  it('cannot switch series typed in by hand', () => {
    const typed = createChart(1, anchor, 'column', 'clustered', [{ values: { literal: [1, 2] } }]);
    expect(canSwitchRowColumn(workbook, typed)).toBe(false);
    expect(switchRowColumn(workbook, typed)).toBe(typed);
  });
});

describe('deletePart', () => {
  it('deletes the selected element as the Delete key does', () => {
    const c = { ...chart(), title: {}, legend: { position: 'bottom' as const } };
    expect(deletePart(c, { kind: 'title' })?.title).toBeNull();
    expect(deletePart(c, { kind: 'legend' })?.legend).toBeNull();
    expect(deletePart(c, { kind: 'gridlines', axis: 'value' })?.valueAxis.majorGridlines).toBe(
      false,
    );
    expect(deletePart(c, { kind: 'series', series: 1 })?.series).toHaveLength(c.series.length - 1);
    expect(deletePart(c, { kind: 'chartArea' })).toBeNull();
  });
});
