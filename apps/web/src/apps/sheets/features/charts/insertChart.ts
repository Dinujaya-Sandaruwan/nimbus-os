import type { RangeRef } from '../../shared/model/address';
import { rectAnchor, type PixelRect } from '../../shared/model/anchor';
import {
  createAxis,
  isPieType,
  isXYType,
  nextChartId,
  type Chart,
  type ChartSeries,
  type ChartType,
} from '../../shared/model/charts';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';
import { applyKind, createChartOfKind, type ChartKind } from './chartKinds';
import { seriesFromRange, type PlotBy, type SeriesLayout } from './detectSeries';
import { chartDataSource, setChartData, switchRowColumn } from './editChart';

/**
 * The working parts of Insert Chart and Change Chart Type: a draft chart
 * from the selection, each subtype drawn from it, Excel's descriptions,
 * and a combo's own series types.
 */

/** Excel's new chart: 5 inches by 3, at 96 pixels an inch. */
export const NEW_CHART_SIZE = { width: 480, height: 288 } as const;

/** Where the chart's data lives, for Insert Chart to read it afresh per type. */
export interface ChartSource {
  sheet: Sheet;
  range: RangeRef;
}

const CLUSTERED: ChartKind = {
  id: 'clustered-column',
  family: 'column',
  label: 'Clustered Column',
  type: 'column',
  grouping: 'clustered',
};

/**
 * The chart Insert > Chart makes of `range` before a type is picked:
 * clustered columns, sized as Excel's, with its top-left corner at `at`
 * (pixels on the sheet).
 */
export function draftChart(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  at: { x: number; y: number },
  kind: ChartKind = CLUSTERED,
): Chart {
  const { series } = seriesFromRange(workbook, sheet, range, kind.type);
  const rect: PixelRect = { ...at, ...NEW_CHART_SIZE };
  return createChartOfKind(nextChartId(sheet.charts), rectAnchor(sheet, rect), kind, series);
}

/**
 * `chart` as subtype `kind`. Inserting, the data is read afresh for the
 * type (an X Y chart takes its first column as X values); `plotBy` picks
 * which way the series run.
 */
export function chartAsKind(
  workbook: Workbook,
  chart: Chart,
  kind: ChartKind,
  source?: ChartSource,
  plotBy?: PlotBy,
): Chart {
  const next = applyKind(chart, kind);
  if (source) return setChartData(workbook, next, source.sheet, source.range, plotBy);
  if (plotBy && chartDataSource(workbook, next)?.plotBy !== plotBy)
    return switchRowColumn(workbook, next);
  return next;
}

/** The ways a chart's series can run, as All Charts' two previews show: one for X Y and pie charts. */
export function plotChoices(
  workbook: Workbook,
  chart: Chart,
  kind: ChartKind,
  source?: ChartSource,
): PlotBy[] {
  if (isXYType(kind.type)) return [];
  const block = source ?? chartDataSource(workbook, chart);
  if (!block) return [];
  const { plotBy } = seriesFromRange(workbook, block.sheet, block.range, kind.type);
  const other: PlotBy = plotBy === 'columns' ? 'rows' : 'columns';
  return [plotBy, other];
}

/** How the chart's data is laid out, for recommending charts. */
export function chartLayout(workbook: Workbook, chart: Chart, source?: ChartSource): SeriesLayout {
  const block = source ?? chartDataSource(workbook, chart);
  if (!block) return { plotBy: 'columns', headerRow: true, headerCol: true, categoryKind: 'text' };
  const { plotBy, headerRow, headerCol, categoryKind } = seriesFromRange(
    workbook,
    block.sheet,
    block.range,
  );
  return { plotBy, headerRow, headerCol, categoryKind };
}

/** The sentence beside a recommended chart, in Excel's words. */
export function kindDescription(kind: ChartKind): string {
  if (kind.combo)
    return 'Highlights different types of information. Use it when the range of values in the chart varies widely or you have mixed types of data.';
  const noun = kind.label.toLowerCase();
  switch (kind.type) {
    case 'column':
    case 'bar':
      if (kind.grouping === 'stacked')
        return `A ${noun} chart is used to compare parts of a whole. Use it to show how a total is divided into parts across categories.`;
      if (kind.grouping === 'percentStacked')
        return `A ${noun} chart is used to compare the percentage each value contributes to a total across categories. Use it when the total is not important.`;
      return kind.type === 'bar'
        ? `A ${noun} chart is used to compare values across a few categories. Use it when the chart shows durations or when the category text is long.`
        : `A ${noun} chart is used to compare values across a few categories. Use it when the order of categories is not important.`;
    case 'line':
      return 'A line chart is used to display trends over time (years, months, and days) or categories when the order is important. Use it when there are many data points and the order is important.';
    case 'area':
      return kind.grouping === 'standard'
        ? 'An area chart is used to display trends over time or categories. Use it to highlight the magnitude of change over time.'
        : `A ${noun} chart is used to show trends of the contribution of each value over time or other category data.`;
    case 'pie':
      return 'Pie charts are used to show proportions of a whole. Use it when the total of your numbers is 100%.';
    case 'doughnut':
      return 'Doughnut charts are used to show proportions of a whole. Use it instead of a pie chart when there are multiple series that relate to a larger sum.';
    case 'scatter':
      return 'A scatter chart is used to compare at least two sets of values or pairs of data. Use it to show relationships between sets of values.';
    case 'bubble':
      return 'A bubble chart is used to compare at least three sets of values. Use it when the sizes of the bubbles carry a third set of values.';
    case 'radar':
      return 'A radar chart is used to show values relative to a center point. Use it when categories are not directly comparable.';
  }
}

/** The types a combo chart's series can take in Excel's custom combination table. */
export const COMBO_SERIES_TYPES: readonly (readonly [ChartType, string])[] = [
  ['column', 'Clustered Column'],
  ['line', 'Line'],
  ['area', 'Area'],
];

/** A combo chart with series `index` drawn as `type`. */
export function setSeriesType(chart: Chart, index: number, type: ChartType): Chart {
  const series = chart.series.map((s, i) => {
    if (i !== index) return s;
    const { type: _type, ...rest } = s;
    return type === chart.type ? rest : { ...rest, type };
  });
  return { ...chart, series };
}

/** A combo chart with series `index` on the secondary axis, or off it. */
export function setSeriesSecondary(chart: Chart, index: number, secondary: boolean): Chart {
  const series: ChartSeries[] = chart.series.map((s, i) => {
    if (i !== index) return s;
    const { secondary: _secondary, ...rest } = s;
    return secondary ? { ...rest, secondary: true } : rest;
  });
  const next: Chart = { ...chart, series };
  if (series.some((s) => s.secondary))
    next.secondaryValueAxis ??= { ...createAxis('value'), majorGridlines: false };
  else delete next.secondaryValueAxis;
  return next;
}

/** Whether the custom combination table applies: a combo of axis charts. */
export function canCombine(chart: Chart): boolean {
  return !isPieType(chart.type) && !isXYType(chart.type) && chart.type !== 'radar';
}
