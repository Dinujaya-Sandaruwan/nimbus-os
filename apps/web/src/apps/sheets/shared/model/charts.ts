import type { DrawingAnchor } from './anchor';

/**
 * Charts as Excel keeps them: objects floating over a sheet, anchored to
 * cells, that plot data series read from ranges. A chart holds references
 * (`Sheet1!$B$2:$B$9`), not values; features/charts resolves them against
 * the workbook to draw it. Colours are Office colour strings (`accent1`,
 * `accent1-25`, `text1+50`, `#rrggbb`), as components/office/color.ts reads
 * them; sizes of lines and text are in points.
 */

/** The chart types of Insert > Charts. A combo chart gives series their own `type`. */
export type ChartType =
  'column' | 'bar' | 'line' | 'area' | 'pie' | 'doughnut' | 'scatter' | 'bubble' | 'radar';

/**
 * How series share a category: side by side (`clustered`), on top of each
 * other (`stacked`), stacked to 100% (`percentStacked`), or each on its own
 * (`standard`: lines, areas, scatter, pie).
 */
export type ChartGrouping = 'clustered' | 'stacked' | 'percentStacked' | 'standard';

/**
 * Data a series reads: a reference with its sheet (`Sheet1!$B$2:$B$9`,
 * without `=`), or literal values (`={1,2,3}`, and what a file's cache
 * held when the reference can't be read).
 */
export interface ChartData {
  ref?: string;
  literal?: (number | string | null)[];
  /** The number format of the values, as the file's cache recorded it. */
  formatCode?: string;
}

/** Text that is typed or read from a cell (`Sheet1!$B$1`). */
export interface ChartText {
  text?: string;
  ref?: string;
}

export interface ChartFont {
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

/** Fill: none, or a solid colour; absent is Automatic. */
export type ChartFill = { type: 'none' } | { type: 'solid'; color: string; transparency?: number };

export type LineDash = 'solid' | 'roundDot' | 'squareDot' | 'dash' | 'dashDot' | 'longDash';

/** Outline or line; absent fields are Automatic. */
export interface ChartLine {
  none?: boolean;
  color?: string;
  /** Points. */
  width?: number;
  dash?: LineDash;
  transparency?: number;
}

/** Format pane > Fill & Line for an area: chart area, plot area, series, legend. */
export interface ShapeFormat {
  fill?: ChartFill;
  line?: ChartLine;
}

export type MarkerSymbol =
  | 'none'
  | 'auto'
  | 'circle'
  | 'square'
  | 'diamond'
  | 'triangle'
  | 'x'
  | 'star'
  | 'dash'
  | 'dot'
  | 'plus';

export interface ChartMarker {
  symbol: MarkerSymbol;
  /** Points, 2 to 72; Excel's default is 5. */
  size?: number;
  fill?: ChartFill;
  line?: ChartLine;
}

/** Where data labels sit; which apply depends on the chart type. */
export type LabelPosition =
  | 'center'
  | 'insideEnd'
  | 'insideBase'
  | 'outsideEnd'
  | 'bestFit'
  | 'left'
  | 'right'
  | 'above'
  | 'below';

export interface DataLabels {
  showValue?: boolean;
  showCategory?: boolean;
  showSeriesName?: boolean;
  showPercent?: boolean;
  showBubbleSize?: boolean;
  showLegendKey?: boolean;
  position?: LabelPosition;
  /** A format code; absent is linked to the source. */
  numberFormat?: string;
  separator?: string;
  font?: ChartFont;
}

export type TrendlineType =
  'linear' | 'exponential' | 'logarithmic' | 'polynomial' | 'power' | 'movingAverage';

export interface Trendline {
  type: TrendlineType;
  /** Polynomial order, 2 to 6. */
  order?: number;
  /** Moving average period, 2 and up. */
  period?: number;
  /** Forecast forward and backward, in x units. */
  forward?: number;
  backward?: number;
  /** Set Intercept, for linear, exponential and polynomial fits. */
  intercept?: number;
  displayEquation?: boolean;
  displayRSquared?: boolean;
  /** A custom name; absent is Excel's automatic one, as "Linear (Sales)". */
  name?: string;
  line?: ChartLine;
}

/** One point's own formatting, as a pie slice coloured by hand. */
export interface PointFormat {
  index: number;
  format: ShapeFormat;
  /** Pie and doughnut: how far the slice is pulled out, in percent of the radius. */
  explosion?: number;
}

export interface ChartSeries {
  /** Series name, typed or from a cell; absent shows "Series1", "Series2"... */
  name?: ChartText;
  /** Category labels, or the X values of a scatter or bubble chart. */
  categories?: ChartData;
  values: ChartData;
  /** Bubble charts: the bubbles' sizes. */
  bubbleSizes?: ChartData;
  /** A combo chart's per-series type; absent is the chart's. */
  type?: ChartType;
  /** Plotted against the secondary axis, on the right. */
  secondary?: boolean;
  format?: ShapeFormat;
  marker?: ChartMarker;
  /** Lines and scatter: Smoothed line. */
  smooth?: boolean;
  /** Columns and bars: Invert if negative. */
  invertIfNegative?: boolean;
  /** Pie and doughnut: how far every slice is pulled out, in percent. */
  explosion?: number;
  points?: PointFormat[];
  dataLabels?: DataLabels;
  trendlines?: Trendline[];
}

export type TickMark = 'none' | 'inside' | 'outside' | 'cross';
export type TickLabelPosition = 'nextTo' | 'low' | 'high' | 'none';

export interface ChartAxis {
  /** Unticked under Chart Elements > Axes: the axis isn't drawn (`c:delete`). */
  visible: boolean;
  title?: ChartTitle | null;
  /** Bounds and units; absent are automatic. */
  min?: number;
  max?: number;
  majorUnit?: number;
  minorUnit?: number;
  /** The tick labels' format; absent is linked to the source data. */
  numberFormat?: string;
  majorGridlines: boolean;
  minorGridlines: boolean;
  /** Categories or values in reverse order. */
  reversed: boolean;
  /** Logarithmic scale and its base (10 by default). */
  logBase?: number;
  majorTickMark: TickMark;
  minorTickMark: TickMark;
  labelPosition: TickLabelPosition;
  /** Where the other axis crosses this one; a number is at that value (or category). */
  crosses?: 'autoZero' | 'min' | 'max' | number;
  /** Category axes: Axis Type. Dates spread points by date. */
  kind?: 'auto' | 'text' | 'date';
  /** Category axes: Position Axis "Between tick marks" (true for columns) or "On tick marks". */
  between?: boolean;
  /** Value axes: Display units, as 1000 for Thousands. */
  displayUnits?: number;
  line?: ChartLine;
  font?: ChartFont;
  gridlines?: ChartLine;
}

export interface ChartTitle extends ChartText {
  /** Shown over the plot rather than taking room above it. */
  overlay?: boolean;
  font?: ChartFont;
}

export type LegendPosition = 'right' | 'left' | 'top' | 'bottom' | 'topRight';

export interface ChartLegend {
  position: LegendPosition;
  overlay?: boolean;
  font?: ChartFont;
  format?: ShapeFormat;
}

/** The colour sets of Chart Design > Change Colors. */
export type ChartColorScheme =
  | 'colorful1'
  | 'colorful2'
  | 'colorful3'
  | 'colorful4'
  | `monochromatic${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13}`;

export type ScatterStyle = 'marker' | 'lineMarker' | 'line' | 'smooth' | 'smoothMarker';

/** What a chart shows for empty cells: gaps, zero, or a line across the gap. */
export type EmptyCells = 'gap' | 'zero' | 'span';

export interface Chart {
  /** Unique among the sheet's drawings; the drawing part's `cNvPr` id. */
  id: number;
  /** Shown in the Name Box and the Selection Pane, as "Chart 1". */
  name: string;
  anchor: DrawingAnchor;
  type: ChartType;
  grouping: ChartGrouping;
  series: ChartSeries[];
  /** Absent: no title. Present without text: the automatic one. */
  title?: ChartTitle | null;
  legend?: ChartLegend | null;
  /** The horizontal (category, or X) axis and the vertical (value) axis; bar charts swap where they're drawn. */
  categoryAxis: ChartAxis;
  valueAxis: ChartAxis;
  /** The axes series marked `secondary` plot against. */
  secondaryValueAxis?: ChartAxis;
  secondaryCategoryAxis?: ChartAxis;
  /** Chart Design > Chart Styles: 1 is Excel's default look. */
  style: number;
  colors: ChartColorScheme;
  /** Pie, doughnut and single-series charts: Vary colors by point. */
  varyColors?: boolean;
  /** Column and bar: Gap Width (0 to 500, % of a bar) and Series Overlap (-100 to 100). */
  gapWidth?: number;
  overlap?: number;
  /** Doughnut: Hole Size, 10 to 90 percent. */
  holeSize?: number;
  /** Pie and doughnut: Angle of first slice, in degrees. */
  firstSliceAngle?: number;
  scatterStyle?: ScatterStyle;
  radarStyle?: 'standard' | 'marker' | 'filled';
  /** Line charts: Line with Markers. */
  markers?: boolean;
  /** Bubble: Scale bubble size to, in percent. */
  bubbleScale?: number;
  dataLabels?: DataLabels;
  chartArea?: ShapeFormat;
  plotArea?: ShapeFormat;
  /** Hidden and Empty Cells: Show data in hidden rows and columns is off. */
  plotVisibleOnly: boolean;
  emptyCells: EmptyCells;
  roundedCorners?: boolean;
  /** Text not otherwise formatted. */
  font?: ChartFont;
}

/** An axis as Excel adds it to a new chart. */
export function createAxis(kind: 'category' | 'value'): ChartAxis {
  return {
    visible: true,
    majorGridlines: kind === 'value',
    minorGridlines: false,
    reversed: false,
    majorTickMark: 'none',
    minorTickMark: 'none',
    labelPosition: 'nextTo',
    crosses: 'autoZero',
  };
}

/** A new chart as Insert > Chart makes it: Style 1, Colorful palette, title, legend at the bottom. */
export function createChart(
  id: number,
  anchor: DrawingAnchor,
  type: ChartType,
  grouping: ChartGrouping,
  series: ChartSeries[],
): Chart {
  const chart: Chart = {
    id,
    name: `Chart ${String(id)}`,
    anchor,
    type,
    grouping,
    series,
    title: {},
    legend: { position: 'bottom' },
    categoryAxis: createAxis('category'),
    valueAxis: createAxis('value'),
    style: 1,
    colors: 'colorful1',
    plotVisibleOnly: true,
    emptyCells: 'gap',
  };
  // Excel leaves the legend off a chart with only one series, except pies.
  if (series.length < 2 && type !== 'pie' && type !== 'doughnut') chart.legend = null;
  if (type === 'scatter' || type === 'bubble') {
    chart.categoryAxis = { ...createAxis('value'), majorGridlines: true };
    chart.valueAxis = createAxis('value');
  }
  return chart;
}

/** The chart types whose series are each drawn whole, without axes. */
export function isPieType(type: ChartType): boolean {
  return type === 'pie' || type === 'doughnut';
}

/** The chart types plotted on X and Y value axes. */
export function isXYType(type: ChartType): boolean {
  return type === 'scatter' || type === 'bubble';
}

/** A series' type, its own in a combo chart or else the chart's. */
export function seriesType(chart: Chart, series: ChartSeries): ChartType {
  return series.type ?? chart.type;
}

/** Whether a chart mixes types or axes, as Insert > Combo charts do. */
export function isCombo(chart: Chart): boolean {
  return chart.series.some(
    (series) => (series.type && series.type !== chart.type) || series.secondary,
  );
}

/** The next free drawing id on a sheet that has `charts` (and other drawings with `taken` ids). */
export function nextChartId(
  charts: readonly Chart[] | undefined,
  taken: Iterable<number> = [],
): number {
  let max = 0;
  for (const chart of charts ?? []) max = Math.max(max, chart.id);
  for (const id of taken) max = Math.max(max, id);
  return max + 1;
}

/** Which axis a part belongs to. */
export type AxisId = 'category' | 'value' | 'secondaryValue';

/** A part of a chart, as a click selects it and the Format pane edits it. */
export type ChartPart =
  | { kind: 'chartArea' }
  | { kind: 'plotArea' }
  | { kind: 'title' }
  | { kind: 'legend'; series?: number; point?: number; trendline?: number }
  | { kind: 'axis'; axis: AxisId }
  | { kind: 'axisTitle'; axis: AxisId }
  | { kind: 'gridlines'; axis: AxisId }
  | { kind: 'series'; series: number; point?: number }
  | { kind: 'dataLabels'; series: number; point?: number }
  | { kind: 'trendline'; series: number; index: number };
