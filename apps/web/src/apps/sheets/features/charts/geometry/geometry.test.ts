import { describe, expect, it } from 'vitest';

import type { CellValue } from '../../../shared/model/values';
import type { Chart } from '../../../shared/model/charts';
import { chartKind, createChartOfKind } from '../chartKinds';
import { seriesFromRange } from '../detectSeries';
import { resolveChart } from '../resolve';
import { testSheet, type TestDate } from '../testSheet';
import { planHorizontal } from './axisLabels';
import { barSlot } from './bars';
import { dateSlots } from './dateAxis';
import { chartGeometry, type Mark, type RectMark, type TextMark } from './index';
import { slicePath } from './pie';

const anchor = {
  from: { row: 0, col: 0, rowOffset: 0, colOffset: 0 },
  to: { row: 10, col: 5, rowOffset: 0, colOffset: 0 },
};

function make(
  kind: string,
  rows: (CellValue | TestDate | undefined)[][],
  edit?: (c: Chart) => Chart,
) {
  const { workbook, sheet } = testSheet(rows);
  const spec = chartKind(kind);
  if (!spec) throw new Error(kind);
  const range = { top: 0, left: 0, bottom: rows.length - 1, right: (rows[0]?.length ?? 1) - 1 };
  const { series } = seriesFromRange(workbook, sheet, range, spec.type);
  let chart = createChartOfKind(1, anchor, spec, series);
  if (edit) chart = edit(chart);
  const data = resolveChart(workbook, chart);
  return { chart, data, geometry: chartGeometry(chart, data, 480, 288) };
}

const SALES = [
  ['', 'North', 'South'],
  ['Q1', 10, 4],
  ['Q2', 20, 8],
  ['Q3', 30, -6],
];

const seriesRects = (marks: Mark[]) =>
  marks.filter((m): m is RectMark => m.type === 'rect' && m.part.kind === 'series');
const texts = (marks: Mark[], kind: string) =>
  marks.filter((m): m is TextMark => m.type === 'text' && m.part.kind === kind);

describe('chart geometry', () => {
  it('draws clustered columns side by side with Excel tooltips', () => {
    const { geometry } = make('clustered-column', SALES);
    const bars = seriesRects(geometry.marks);
    expect(bars).toHaveLength(6);
    expect(bars[0]?.tooltip).toEqual(['Series "North" Point "Q1"', 'Value: 10']);
    // North's Q1 sits left of South's Q1, and taller columns are taller.
    const [n1, n2, , s1] = bars;
    expect(n1 && s1 && n1.x < s1.x).toBe(true);
    expect(n1 && n2 && n2.height > n1.height).toBe(true);
    // The negative South Q3 grows down from zero.
    const s3 = bars[5];
    const zeroY = s1 ? s1.y + s1.height : 0;
    expect(s3 && Math.abs(s3.y - zeroY) < 0.5).toBe(true);
    const labels = texts(geometry.marks, 'axis').map((t) => t.lines.join(' '));
    expect(labels).toEqual(expect.arrayContaining(['Q1', 'Q2', 'Q3', '0', '30']));
    expect(
      geometry.marks.some((m) => m.tooltip?.[0] === 'Vertical (Value) Axis Major Gridlines'),
    ).toBe(true);
  });

  it("puts a bar chart's first category at the bottom", () => {
    const { geometry } = make('clustered-bar', SALES);
    const bars = seriesRects(geometry.marks);
    const q1 = bars[0];
    const q3 = bars[2];
    expect(q1 && q3 && q1.y > q3.y).toBe(true);
    expect(q1 && q1.width > 0).toBe(true);
  });

  it('stacks columns on one another', () => {
    const { geometry } = make('stacked-column', [
      ['', 'A', 'B'],
      ['x', 10, 5],
      ['y', 1, 1],
    ]);
    const [a, , b] = seriesRects(geometry.marks);
    expect(a && b && Math.abs(b.y + b.height - a.y) < 0.5).toBe(true);
    expect(a && b && Math.abs(a.x - b.x) < 0.01).toBe(true);
  });

  it('draws lines with markers and a gap at an empty cell', () => {
    const { geometry } = make('standard-line-markers', [
      ['', 'A'],
      ['a', 1],
      ['b', 3],
      ['c', null],
      ['d', 2],
    ]);
    const line = geometry.marks.find((m) => m.type === 'path' && m.part.kind === 'series');
    expect(line?.type === 'path' && (line.d.match(/M/g) ?? []).length).toBe(2);
    const markers = geometry.marks.filter((m) => m.type === 'marker');
    expect(markers).toHaveLength(3);
  });

  it('cuts a pie into slices that show their share', () => {
    const { geometry } = make('pie', [
      ['', 'Share'],
      ['a', 1],
      ['b', 3],
    ]);
    const slices = geometry.marks.filter((m) => m.part.kind === 'series');
    expect(slices).toHaveLength(2);
    expect(slices[1]?.tooltip).toEqual(['Series "Share" Point "b"', 'Value: 3 (75%)']);
    // A pie has a legend of its points.
    expect(texts(geometry.marks, 'legend').map((t) => t.lines[0])).toEqual(['a', 'b']);
  });

  it('rings a doughnut per series', () => {
    const { geometry } = make('doughnut', SALES.slice(0, 3));
    expect(geometry.marks.filter((m) => m.part.kind === 'series')).toHaveLength(4);
  });

  it('plots scatter points by X and Y', () => {
    const { geometry } = make('scatter', [
      ['x', 'y'],
      [1, 10],
      [4, 40],
    ]);
    const points = geometry.marks.filter((m) => m.type === 'marker' && m.part.kind === 'series');
    expect(points).toHaveLength(2);
    expect(points[1]?.tooltip).toEqual(['Series "y" Point "4"', '(4, 40)']);
    const [p, q] = points;
    expect(p?.type === 'marker' && q?.type === 'marker' && q.x > p.x && q.y < p.y).toBe(true);
  });

  it('sizes bubbles by area', () => {
    const { geometry } = make('bubble', [
      ['x', 'y', 'size'],
      [1, 1, 1],
      [2, 2, 4],
    ]);
    const bubbles = geometry.marks.filter((m) => m.type === 'marker' && m.part.kind === 'series');
    const [a, b] = bubbles;
    expect(a?.type === 'marker' && b?.type === 'marker' && Math.round(b.size / a.size)).toBe(2);
    expect(b?.tooltip?.[2]).toBe('Size: 4');
  });

  it('webs a radar chart', () => {
    const { geometry } = make('radar', SALES);
    expect(
      geometry.marks.filter((m) => m.type === 'path' && m.part.kind === 'series'),
    ).toHaveLength(2);
    expect(texts(geometry.marks, 'axis').map((t) => t.lines[0])).toEqual(
      expect.arrayContaining(['Q1', 'Q2', 'Q3']),
    );
  });

  it('labels points with their values', () => {
    const { geometry } = make('clustered-column', SALES, (c) => ({
      ...c,
      dataLabels: { showValue: true },
    }));
    expect(texts(geometry.marks, 'dataLabels').map((t) => t.lines[0])).toEqual([
      '10',
      '20',
      '30',
      '4',
      '8',
      '-6',
    ]);
  });

  it('draws a trendline with its equation and R²', () => {
    const { geometry } = make(
      'scatter',
      [
        ['x', 'y'],
        [1, 2],
        [2, 4],
        [3, 6],
      ],
      (c) => ({
        ...c,
        series: c.series.map((s) => ({
          ...s,
          trendlines: [{ type: 'linear', displayEquation: true, displayRSquared: true }],
        })),
      }),
    );
    const label = texts(geometry.marks, 'trendline')[0];
    expect(label?.lines).toEqual(['y = 2x', 'R² = 1']);
  });

  it('titles a one-series chart with the series name', () => {
    const { geometry } = make(
      'clustered-column',
      SALES.map((r) => r.slice(0, 2)),
    );
    expect(texts(geometry.marks, 'title')[0]?.lines).toEqual(['North']);
  });
});

describe('chart geometry helpers', () => {
  it('shares a slot among clustered bars by gap width', () => {
    const slot = barSlot(100, 2, 150, 0);
    expect(slot.width).toBeCloseTo(100 / 3.5);
    expect(slot.offset(0)).toBeCloseTo(-50 + slot.width * 0.75);
    expect(slot.offset(1) - slot.offset(0)).toBeCloseTo(slot.width);
  });

  it('spreads monthly dates by month', () => {
    // 1 Jan, 1 Feb and 1 Apr 2024.
    const slots = dateSlots([45292, 45323, 45383]);
    expect(slots?.base).toBe('months');
    expect(slots?.count).toBe(4);
    expect(slots?.slotOf(45383)).toBe(3);
    expect(slots?.serialAt(2)).toBe(45352);
  });

  it("turns labels that don't fit and skips ones that would overlap", () => {
    const plan = planHorizontal(
      ['A long category name', 'Another long one', 'Third', 'Fourth'],
      8,
      12,
      100,
    );
    expect(plan.rotate).toBe(-45);
    expect(plan.labels.length).toBeLessThan(4);
    expect(planHorizontal(['a', 'b'], 40, 12, 100).rotate).toBe(0);
  });

  it('draws a whole slice as a closed circle', () => {
    expect(slicePath(50, 50, 0, 40, 0, 360)).toMatch(/A40,40 0 1 1 50,90A40,40 0 1 1 50,10Z/);
  });
});
