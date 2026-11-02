import type { RangeRef } from '../../shared/model/address';
import {
  isPieType,
  isXYType,
  type Chart,
  type ChartAxis,
  type ChartColorScheme,
  type ChartSeries,
  type DataLabels,
  type LabelPosition,
  type LegendPosition,
  type TrendlineType,
} from '../../shared/model/charts';
import type { Sheet } from '../../shared/model/sheet';
import { sheetByName, type Workbook } from '../../shared/model/workbook';
import { chartStyle } from './chartStyles';
import type { ChartPart } from './geometry/types';
import {
  chartSourceRange,
  otherPlotBy,
  seriesFromRange,
  seriesPlotBy,
  type PlotBy,
} from './detectSeries';

/**
 * The edits Chart Design makes and the Chart Elements "+" button offers:
 * turning elements on and off, Quick Layout, Chart Styles, Change Colors,
 * Switch Row/Column and Select Data. Each returns a new chart.
 */

export type ChartElement =
  'axes' | 'axisTitles' | 'chartTitle' | 'dataLabels' | 'gridlines' | 'legend' | 'trendline';

/** Which axis an element applies to: the category (X) or the value (Y) one. */
export type AxisWhich = 'category' | 'value';

/** The elements the "+" fly-out lists for a chart, in its order. */
export function chartElementsFor(chart: Chart): ChartElement[] {
  if (isPieType(chart.type)) return ['chartTitle', 'dataLabels', 'legend'];
  const elements: ChartElement[] = [
    'axes',
    'axisTitles',
    'chartTitle',
    'dataLabels',
    'gridlines',
    'legend',
  ];
  if (chart.type !== 'radar' && chart.grouping !== 'stacked' && chart.grouping !== 'percentStacked')
    elements.push('trendline');
  return elements;
}

export const ELEMENT_LABELS: Record<ChartElement, string> = {
  axes: 'Axes',
  axisTitles: 'Axis Titles',
  chartTitle: 'Chart Title',
  dataLabels: 'Data Labels',
  gridlines: 'Gridlines',
  legend: 'Legend',
  trendline: 'Trendline',
};

const labelsOn = (labels: DataLabels | undefined) =>
  Boolean(
    labels &&
    (labels.showValue ||
      labels.showCategory ||
      labels.showSeriesName ||
      labels.showPercent ||
      labels.showBubbleSize),
  );

/** Whether an element shows, as the fly-out's check boxes tick it. */
export function hasElement(chart: Chart, element: ChartElement): boolean {
  switch (element) {
    case 'axes':
      return chart.categoryAxis.visible || chart.valueAxis.visible;
    case 'axisTitles':
      return Boolean(chart.categoryAxis.title) || Boolean(chart.valueAxis.title);
    case 'chartTitle':
      return Boolean(chart.title);
    case 'dataLabels':
      return labelsOn(chart.dataLabels) || chart.series.some((s) => labelsOn(s.dataLabels));
    case 'gridlines':
      return [chart.categoryAxis, chart.valueAxis].some(
        (a) => a.majorGridlines || a.minorGridlines,
      );
    case 'legend':
      return Boolean(chart.legend);
    case 'trendline':
      return chart.series.some((s) => s.trendlines?.length);
  }
}

/** "Primary Horizontal" or "Primary Vertical" for an axis, as bar charts turn them round. */
export function axisLabel(chart: Chart, which: AxisWhich): string {
  const horizontal = (which === 'category') !== (chart.type === 'bar');
  return `Primary ${horizontal ? 'Horizontal' : 'Vertical'}`;
}

const axisKey = (which: AxisWhich) => (which === 'category' ? 'categoryAxis' : 'valueAxis');

function withAxis(chart: Chart, which: AxisWhich, patch: Partial<ChartAxis>): Chart {
  const key = axisKey(which);
  return { ...chart, [key]: { ...chart[key], ...patch } };
}

/** The data labels Excel turns on: values, plus percentages on a pie. */
export function defaultLabels(chart: Chart, position?: LabelPosition): DataLabels {
  const labels: DataLabels = isPieType(chart.type)
    ? { showPercent: true, showValue: false }
    : { showValue: true };
  if (position) labels.position = position;
  return labels;
}

/** A label position that suits the chart type, as Excel's default. */
export function defaultLabelPosition(chart: Chart): LabelPosition {
  if (isPieType(chart.type)) return chart.type === 'pie' ? 'bestFit' : 'center';
  if (chart.type === 'column' || chart.type === 'bar')
    return chart.grouping === 'clustered' ? 'outsideEnd' : 'center';
  if (chart.type === 'area') return 'center';
  return 'right';
}

/**
 * Turns an element on or off, as the "+" fly-out's check box does; the
 * fly-out's arrow menus pass `option` (an axis, a legend or label position,
 * a trendline type).
 */
export function setElement(
  chart: Chart,
  element: ChartElement,
  on: boolean,
  option?: AxisWhich | LegendPosition | LabelPosition | TrendlineType | 'overlay',
): Chart {
  switch (element) {
    case 'axes': {
      if (option === 'category' || option === 'value')
        return withAxis(chart, option, { visible: on });
      return withAxis(withAxis(chart, 'category', { visible: on }), 'value', { visible: on });
    }
    case 'axisTitles': {
      const axes: AxisWhich[] =
        option === 'category' || option === 'value' ? [option] : ['category', 'value'];
      return axes.reduce(
        (next, which) =>
          withAxis(next, which, {
            title: on ? (next[axisKey(which)].title ?? { text: 'Axis Title' }) : null,
          }),
        chart,
      );
    }
    case 'chartTitle':
      return {
        ...chart,
        title: on ? { ...(chart.title ?? {}), overlay: option === 'overlay' } : null,
      };
    case 'dataLabels': {
      const position = (option as LabelPosition | undefined) ?? defaultLabelPosition(chart);
      const series = chart.series.map((s) => {
        const { dataLabels: _labels, ...rest } = s;
        return rest;
      });
      const { dataLabels: _labels, ...rest } = chart;
      if (!on) return { ...rest, series };
      return {
        ...rest,
        series,
        dataLabels: { ...defaultLabels(chart), ...chart.dataLabels, position },
      };
    }
    case 'gridlines': {
      if (option === 'category' || option === 'value')
        return withAxis(chart, option, { majorGridlines: on });
      const next = withAxis(chart, 'value', { majorGridlines: on });
      return on
        ? next
        : withAxis(next, 'category', { majorGridlines: false, minorGridlines: false });
    }
    case 'legend':
      return {
        ...chart,
        legend: on
          ? {
              ...(chart.legend ?? {}),
              position:
                (option as LegendPosition | undefined) ?? chart.legend?.position ?? 'bottom',
            }
          : null,
      };
    case 'trendline': {
      // Off clears every series; on adds one to the first series, as Excel does for one series.
      if (!on) return { ...chart, series: chart.series.map(withoutTrendlines) };
      const type = (option as TrendlineType | undefined) ?? 'linear';
      const trend = type === 'movingAverage' ? { type, period: 2 } : { type };
      return {
        ...chart,
        series: chart.series.map((s, i) => (i === 0 ? { ...s, trendlines: [trend] } : s)),
      };
    }
  }
}

function withoutTrendlines(series: ChartSeries): ChartSeries {
  const { trendlines: _trendlines, ...rest } = series;
  return rest;
}

// ---- Quick Layout ----

export interface QuickLayout {
  id: number;
  title: boolean;
  legend: LegendPosition | null;
  categoryTitle: boolean;
  valueTitle: boolean;
  gridlines: boolean;
  valueAxis: boolean;
  dataLabels: LabelPosition | null;
  gapWidth?: number;
}

const layout = (id: number, spec: Omit<QuickLayout, 'id'>): QuickLayout => ({ id, ...spec });

/** Chart Design > Quick Layout, as Excel offers them for columns, bars and lines. */
export const QUICK_LAYOUTS: readonly QuickLayout[] = [
  layout(1, {
    title: true,
    legend: 'right',
    categoryTitle: false,
    valueTitle: false,
    gridlines: true,
    valueAxis: true,
    dataLabels: null,
  }),
  layout(2, {
    title: true,
    legend: 'top',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'outsideEnd',
  }),
  layout(3, {
    title: true,
    legend: 'bottom',
    categoryTitle: false,
    valueTitle: false,
    gridlines: true,
    valueAxis: true,
    dataLabels: null,
  }),
  layout(4, {
    title: false,
    legend: 'bottom',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: true,
    dataLabels: 'outsideEnd',
  }),
  layout(5, {
    title: true,
    legend: null,
    categoryTitle: false,
    valueTitle: true,
    gridlines: true,
    valueAxis: true,
    dataLabels: null,
  }),
  layout(6, {
    title: true,
    legend: null,
    categoryTitle: false,
    valueTitle: true,
    gridlines: false,
    valueAxis: true,
    dataLabels: 'outsideEnd',
  }),
  layout(7, {
    title: false,
    legend: 'right',
    categoryTitle: true,
    valueTitle: true,
    gridlines: true,
    valueAxis: true,
    dataLabels: null,
  }),
  layout(8, {
    title: true,
    legend: null,
    categoryTitle: true,
    valueTitle: true,
    gridlines: false,
    valueAxis: true,
    dataLabels: null,
    gapWidth: 0,
  }),
  layout(9, {
    title: true,
    legend: 'right',
    categoryTitle: true,
    valueTitle: true,
    gridlines: true,
    valueAxis: true,
    dataLabels: null,
  }),
  layout(10, {
    title: true,
    legend: 'right',
    categoryTitle: false,
    valueTitle: false,
    gridlines: true,
    valueAxis: true,
    dataLabels: 'center',
    gapWidth: 50,
  }),
];

/** Quick layouts for pies and doughnuts: title, legend and labels only. */
export const PIE_LAYOUTS: readonly QuickLayout[] = [
  layout(1, {
    title: true,
    legend: null,
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'bestFit',
  }),
  layout(2, {
    title: true,
    legend: 'top',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'bestFit',
  }),
  layout(3, {
    title: false,
    legend: 'bottom',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: null,
  }),
  layout(4, {
    title: false,
    legend: 'bottom',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'insideEnd',
  }),
  layout(5, {
    title: true,
    legend: null,
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'insideEnd',
  }),
  layout(6, {
    title: true,
    legend: 'right',
    categoryTitle: false,
    valueTitle: false,
    gridlines: false,
    valueAxis: false,
    dataLabels: 'bestFit',
  }),
];

export function quickLayoutsFor(chart: Chart): readonly QuickLayout[] {
  return isPieType(chart.type) ? PIE_LAYOUTS : QUICK_LAYOUTS;
}

/** Chart Design > Quick Layout: sets the elements the layout calls for. */
export function applyQuickLayout(chart: Chart, quick: QuickLayout): Chart {
  let next: Chart = {
    ...chart,
    title: quick.title ? (chart.title ?? {}) : null,
    legend: quick.legend ? { ...(chart.legend ?? {}), position: quick.legend } : null,
  };
  next = setElement(next, 'dataLabels', quick.dataLabels !== null, quick.dataLabels ?? undefined);
  if (isPieType(chart.type)) {
    if (quick.dataLabels && quick.legend === null && next.dataLabels)
      next.dataLabels = { ...next.dataLabels, showCategory: true };
    return next;
  }
  next = withAxis(next, 'category', {
    title: quick.categoryTitle ? (chart.categoryAxis.title ?? { text: 'Axis Title' }) : null,
    ...(isXYType(chart.type) ? { majorGridlines: quick.gridlines } : {}),
  });
  next = withAxis(next, 'value', {
    title: quick.valueTitle ? (chart.valueAxis.title ?? { text: 'Axis Title' }) : null,
    majorGridlines: quick.gridlines,
    visible: quick.valueAxis,
  });
  if (quick.gapWidth !== undefined && (chart.type === 'column' || chart.type === 'bar'))
    next.gapWidth = quick.gapWidth;
  return next;
}

// ---- Styles and colours ----

function withoutFormats(series: ChartSeries): ChartSeries {
  const { format: _format, points: _points, marker, ...rest } = series;
  // The marker's symbol is a choice, its colours are formatting.
  return marker ? { ...rest, marker: { symbol: marker.symbol, size: marker.size } } : rest;
}

/**
 * Chart Design > Chart Styles: the style's look and the elements it turns
 * on, with hand-made fills and lines cleared, as Excel resets them.
 */
export function applyChartStyle(chart: Chart, styleId: number): Chart {
  const style = chartStyle(styleId);
  let next: Chart = {
    ...chart,
    style: style.id,
    series: chart.series.map(withoutFormats),
    legend: style.legend ? { position: style.legend } : null,
  };
  delete next.chartArea;
  delete next.plotArea;
  if (isPieType(chart.type)) {
    next.legend = { position: style.legend ?? 'bottom' };
    return setElement(next, 'dataLabels', Boolean(style.dataLabels));
  }
  next = withAxis(next, 'value', { majorGridlines: style.gridlines, visible: style.valueAxis });
  next = setElement(next, 'dataLabels', Boolean(style.dataLabels), style.dataLabels);
  if (style.gapWidth !== undefined) next.gapWidth = style.gapWidth;
  else delete next.gapWidth;
  next.markers = chart.type === 'line' ? style.markers || chart.markers : chart.markers;
  if (next.markers === undefined) delete next.markers;
  return next;
}

/** Chart Design > Change Colors: the palette, over any series coloured by hand. */
export function applyColorScheme(chart: Chart, colors: ChartColorScheme): Chart {
  return { ...chart, colors, series: chart.series.map(withoutFormats) };
}

// ---- Data ----

/** The block a chart's data comes from and which way its series run, when it has one. */
export function chartDataSource(
  workbook: Workbook,
  chart: Chart,
): { sheet: Sheet; range: RangeRef; plotBy: PlotBy } | null {
  const source = chartSourceRange(chart.series);
  const sheet = source && sheetByName(workbook, source.sheet);
  if (!source || !sheet) return null;
  return { sheet, range: source.range, plotBy: seriesPlotBy(chart.series) };
}

/**
 * The chart's series read afresh from `range` (Select Data > Chart data
 * range), plotted by `plotBy`; series keep their formatting by position.
 */
export function setChartData(
  workbook: Workbook,
  chart: Chart,
  sheet: Sheet,
  range: RangeRef,
  plotBy?: PlotBy,
): Chart {
  const found = seriesFromRange(workbook, sheet, range, chart.type, plotBy);
  const series = found.series.map((s, i) => {
    const old = chart.series[i];
    if (!old) return s;
    const {
      name: _name,
      categories: _categories,
      values: _values,
      bubbleSizes: _sizes,
      ...kept
    } = old;
    return { ...kept, ...s };
  });
  const next = { ...chart, series };
  // Excel's one-series chart drops its legend, and gains one with a second series.
  if (!isPieType(chart.type)) {
    if (series.length < 2 && chart.series.length >= 2) next.legend = null;
    if (series.length >= 2 && chart.series.length < 2 && !chart.legend)
      next.legend = { position: 'bottom' };
  }
  return next;
}

/** Whether Switch Row/Column can work: the series come from one block of cells. */
export function canSwitchRowColumn(workbook: Workbook, chart: Chart): boolean {
  return !isXYType(chart.type) && chartDataSource(workbook, chart) !== null;
}

/** Chart Design > Switch Row/Column: series from the block's other direction. */
export function switchRowColumn(workbook: Workbook, chart: Chart): Chart {
  const source = chartDataSource(workbook, chart);
  if (!source) return chart;
  return setChartData(workbook, chart, source.sheet, source.range, otherPlotBy(source.plotBy));
}

// ---- Delete ----

/** The axis key a part's axis is kept under. */
const partAxisKey = (axis: 'category' | 'value' | 'secondaryValue') =>
  axis === 'category' ? 'categoryAxis' : axis === 'value' ? 'valueAxis' : 'secondaryValueAxis';

/**
 * The chart with a selected element deleted, as pressing Delete does: a
 * title, legend, axis, gridlines, labels, trendline or a whole series.
 * Null when the part can't go on its own (the chart area or plot area),
 * so Delete removes the chart instead or does nothing.
 */
export function deletePart(chart: Chart, part: ChartPart): Chart | null {
  switch (part.kind) {
    case 'title':
      return { ...chart, title: null };
    case 'legend':
      return part.series === undefined ? { ...chart, legend: null } : null;
    case 'axis':
    case 'axisTitle':
    case 'gridlines': {
      const key = partAxisKey(part.axis);
      const axis = chart[key];
      if (!axis) return null;
      const patch: Partial<ChartAxis> =
        part.kind === 'axis'
          ? { visible: false }
          : part.kind === 'axisTitle'
            ? { title: null }
            : { majorGridlines: false, minorGridlines: false };
      return { ...chart, [key]: { ...axis, ...patch } };
    }
    case 'dataLabels':
      // An empty set of labels on the series overrides the chart's.
      return {
        ...chart,
        series: chart.series.map((s, i) => (i === part.series ? { ...s, dataLabels: {} } : s)),
      };
    case 'trendline':
      return {
        ...chart,
        series: chart.series.map((s, i) =>
          i === part.series
            ? { ...s, trendlines: (s.trendlines ?? []).filter((_, t) => t !== part.index) }
            : s,
        ),
      };
    case 'series':
      return { ...chart, series: chart.series.filter((_, i) => i !== part.series) };
    case 'chartArea':
    case 'plotArea':
      return null;
  }
}
