import type {
  ChartAxis,
  ChartType,
  LabelPosition,
  MarkerSymbol,
  TickLabelPosition,
  TickMark,
  TrendlineType,
} from '../../../shared/model/charts';

/**
 * Names shared by the chart part's writer and reader (`xl/charts/chartN.xml`,
 * DrawingML's `c:chartSpace`): how the model's words map to the file's.
 */

export const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
export const CHART_TYPE = 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml';
export const REL_CHART =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart';

/**
 * Sheets keeps a chart's Chart Style and Change Colors choice in an
 * extension of its own, which Excel passes over as the schema lets it.
 */
export const STYLE_EXT_URI = '{6F2FDA54-2C5C-4E3F-9D0B-5E0F7A53C1D9}';
export const NS_SHEETS_CHART = 'urn:nimbus-os:sheets:chart';

/** Each chart type's group element in a plot area. */
export const GROUP_ELEMENT: Record<ChartType, string> = {
  column: 'barChart',
  bar: 'barChart',
  line: 'lineChart',
  area: 'areaChart',
  pie: 'pieChart',
  doughnut: 'doughnutChart',
  scatter: 'scatterChart',
  bubble: 'bubbleChart',
  radar: 'radarChart',
};

/** Group elements Sheets reads as the nearest type it draws (3-D as flat, stock as lines). */
export const GROUP_TYPES: Record<string, ChartType> = {
  barChart: 'column',
  bar3DChart: 'column',
  lineChart: 'line',
  line3DChart: 'line',
  stockChart: 'line',
  areaChart: 'area',
  area3DChart: 'area',
  pieChart: 'pie',
  pie3DChart: 'pie',
  ofPieChart: 'pie',
  doughnutChart: 'doughnut',
  scatterChart: 'scatter',
  bubbleChart: 'bubble',
  radarChart: 'radar',
};

export const LABEL_POS_OUT: Record<LabelPosition, string> = {
  center: 'ctr',
  insideEnd: 'inEnd',
  insideBase: 'inBase',
  outsideEnd: 'outEnd',
  bestFit: 'bestFit',
  left: 'l',
  right: 'r',
  above: 't',
  below: 'b',
};

export const TICK_OUT: Record<TickMark, string> = {
  none: 'none',
  inside: 'in',
  outside: 'out',
  cross: 'cross',
};

export const TICK_LABEL_OUT: Record<TickLabelPosition, string> = {
  nextTo: 'nextTo',
  low: 'low',
  high: 'high',
  none: 'none',
};

export const TRENDLINE_OUT: Record<TrendlineType, string> = {
  linear: 'linear',
  exponential: 'exp',
  logarithmic: 'log',
  polynomial: 'poly',
  power: 'power',
  movingAverage: 'movingAvg',
};

export const MARKER_SYMBOLS: readonly MarkerSymbol[] = [
  'none',
  'auto',
  'circle',
  'square',
  'diamond',
  'triangle',
  'x',
  'star',
  'dash',
  'dot',
  'plus',
];

/** Display units by the name `c:builtInUnit` gives them. */
export const BUILT_IN_UNITS: Record<string, number> = {
  hundreds: 1e2,
  thousands: 1e3,
  tenThousands: 1e4,
  hundredThousands: 1e5,
  millions: 1e6,
  tenMillions: 1e7,
  hundredMillions: 1e8,
  billions: 1e9,
  trillions: 1e12,
};

/** Axis ids, which only need to be unique within a chart. */
export const AXIS_IDS = {
  category: 500000001,
  value: 500000002,
  secondaryCategory: 500000003,
  secondaryValue: 500000004,
} as const;

/** Inverts a record of names, for reading. */
export function invert<K extends string>(record: Record<K, string>): Record<string, K> {
  const out: Record<string, K> = {};
  for (const [key, value] of Object.entries(record) as [K, string][]) out[value] = key;
  return out;
}

/** Excel's Automatic for a value axis' crossing, for comparing what a file holds. */
export const isAutoCrossing = (axis: ChartAxis) =>
  axis.crosses === undefined || axis.crosses === 'autoZero';
