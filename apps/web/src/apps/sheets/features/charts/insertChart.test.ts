import { describe, expect, it } from 'vitest';

import { anchorRect } from '../../shared/model/anchor';
import { chartKind } from './chartKinds';
import {
  chartAsKind,
  draftChart,
  kindDescription,
  plotChoices,
  setSeriesSecondary,
  setSeriesType,
} from './insertChart';
import { testSheet } from './testSheet';

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
  ['Q3', 30, 9],
];
const RANGE = { top: 0, left: 0, bottom: 3, right: 2 };

function kind(id: string) {
  const found = chartKind(id);
  if (!found) throw new Error(id);
  return found;
}

describe('draftChart', () => {
  it('makes Excel’s 480 by 288 clustered column chart at a point', () => {
    const { workbook, sheet } = testSheet(SALES);
    const chart = draftChart(workbook, sheet, RANGE, { x: 200, y: 40 });
    expect(chart.type).toBe('column');
    expect(chart.series.map((s) => s.values.ref)).toEqual(['Sheet1!$B$2:$B$4', 'Sheet1!$C$2:$C$4']);
    expect(anchorRect(sheet, chart.anchor)).toMatchObject({
      x: 200,
      y: 40,
      width: 480,
      height: 288,
    });
  });
});

describe('chartAsKind', () => {
  it('reads the data afresh when inserting, and runs series either way', () => {
    const { workbook, sheet } = testSheet(SALES);
    const source = { sheet, range: RANGE };
    const draft = draftChart(workbook, sheet, RANGE, { x: 0, y: 0 });
    const line = chartAsKind(workbook, draft, kind('standard-line'), source);
    expect(line.type).toBe('line');
    expect(line.series).toHaveLength(2);
    const byRows = chartAsKind(workbook, draft, kind('standard-line'), source, 'rows');
    expect(byRows.series).toHaveLength(3);
    expect(plotChoices(workbook, draft, kind('clustered-column'), source)).toEqual([
      'columns',
      'rows',
    ]);
    expect(plotChoices(workbook, draft, kind('scatter'), source)).toEqual([]);
  });

  it('switches an existing chart’s series without a source', () => {
    const { workbook, sheet } = testSheet(SALES);
    const draft = draftChart(workbook, sheet, RANGE, { x: 0, y: 0 });
    expect(
      chartAsKind(workbook, draft, kind('clustered-bar'), undefined, 'rows').series,
    ).toHaveLength(3);
  });
});

describe('combo series', () => {
  it('sets a series’ type and axis, adding the secondary axis as needed', () => {
    const { workbook, sheet } = testSheet(SALES);
    const draft = draftChart(workbook, sheet, RANGE, { x: 0, y: 0 });
    const line = setSeriesType(draft, 1, 'line');
    expect(line.series[1]?.type).toBe('line');
    expect(setSeriesType(line, 1, 'column').series[1]?.type).toBeUndefined();
    const second = setSeriesSecondary(line, 1, true);
    expect(second.series[1]?.secondary).toBe(true);
    expect(second.secondaryValueAxis).toBeDefined();
    expect(setSeriesSecondary(second, 1, false).secondaryValueAxis).toBeUndefined();
  });
});

describe('kindDescription', () => {
  it('words each chart as Excel does', () => {
    expect(kindDescription(kind('clustered-column'))).toMatch(/^A clustered column chart is used/);
    expect(kindDescription(kind('pie'))).toMatch(/proportions of a whole/);
  });
});
