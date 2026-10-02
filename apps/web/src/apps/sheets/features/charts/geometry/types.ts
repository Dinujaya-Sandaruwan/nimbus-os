import type { MarkerSymbol } from '../../../shared/model/charts';

/**
 * A chart laid out: marks in pixels, in the order they're painted, each
 * knowing which part of the chart it belongs to (for selecting and
 * formatting it) and what its tooltip says. ChartView only paints these.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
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

interface MarkBase {
  part: ChartPart;
  /** Hover text, a line per entry, as Excel's chart tips show it. */
  tooltip?: string[];
  opacity?: number;
  /** Clipped to the plot area, as series and trendlines are when an axis is fixed short of them. */
  clip?: boolean;
}

export interface RectMark extends MarkBase {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string | null;
  stroke?: string | null;
  strokeWidth?: number;
  radius?: number;
}

export interface PathMark extends MarkBase {
  type: 'path';
  d: string;
  fill: string | null;
  stroke: string | null;
  strokeWidth?: number;
  dash?: string;
  fillOpacity?: number;
}

export interface MarkerMark extends MarkBase {
  type: 'marker';
  symbol: Exclude<MarkerSymbol, 'none' | 'auto'>;
  x: number;
  y: number;
  /** Pixels across. */
  size: number;
  fill: string | null;
  stroke: string | null;
  strokeWidth?: number;
}

export interface TextMark extends MarkBase {
  type: 'text';
  lines: string[];
  x: number;
  y: number;
  /** Pixels. */
  size: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  /** Horizontal anchor, and where `y` is on the block: its top, middle or bottom. */
  anchor: 'start' | 'middle' | 'end';
  baseline: 'top' | 'middle' | 'bottom';
  /** Degrees clockwise about (x, y). */
  rotate?: number;
  /** Superscript runs, for trendline equations: indices of lines' parts are in `runs`. */
  runs?: { text: string; superscript?: boolean }[][];
}

export type Mark = RectMark | PathMark | MarkerMark | TextMark;

export interface ChartGeometry {
  width: number;
  height: number;
  plot: Rect;
  marks: Mark[];
}

/**
 * Where a plotted point landed, for data labels and trendlines to find:
 * a marker's centre, the end of a bar, or a slice's middle.
 */
export interface PlottedPoint {
  series: number;
  point: number;
  value: number;
  x: number;
  y: number;
  /** A column, bar or slice's own box, which labels sit inside or past. */
  box?: Rect;
  /** Which way a bar grows from its base, or a slice faces: a unit vector. */
  out?: { dx: number; dy: number };
  /** A slice's share of its pie; a bubble's size; a scatter point's X. */
  percent?: number;
  size?: number;
  xValue?: number;
  /** A slice's angles and radii, for labels inside or outside it. */
  slice?: { start: number; end: number; inner: number; outer: number; cx: number; cy: number };
}

/** A plotter's output: its marks and where its points landed. */
export interface Plotted {
  marks: Mark[];
  points: PlottedPoint[];
}
