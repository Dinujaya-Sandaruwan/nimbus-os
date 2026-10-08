import { parseSheetA1 } from '../../../shared/model/address';
import type { DrawingAnchor } from '../../../shared/model/anchor';
import {
  createAxis,
  isPieType,
  isXYType,
  type Chart,
  type ChartAxis,
  type ChartData,
  type ChartGrouping,
  type ChartLegend,
  type ChartMarker,
  type ChartSeries,
  type ChartTitle,
  type ChartType,
  type DataLabels,
  type EmptyCells,
  type LegendPosition,
  type MarkerSymbol,
  type PointFormat,
  type ScatterStyle,
  type Trendline,
} from '../../../shared/model/charts';
import { sheetByName, type Workbook } from '../../../shared/model/workbook';
import { readLine, readRunProps, readSpPr } from '../../../shared/ooxml/dml';
import {
  attr,
  boolAttr,
  findAll,
  kid,
  kidAt,
  kids,
  numAttr,
  textOf,
} from '../../../shared/ooxml/xml';
import { chartStyle } from '../chartStyles';
import { COLOR_SCHEMES } from '../palette';
import {
  BUILT_IN_UNITS,
  GROUP_TYPES,
  LABEL_POS_OUT,
  MARKER_SYMBOLS,
  STYLE_EXT_URI,
  TICK_LABEL_OUT,
  TICK_OUT,
  TRENDLINE_OUT,
  invert,
} from './chartXml';

/**
 * A chart part (`c:chartSpace`) read back into a chart. Group elements
 * Sheets doesn't draw (3-D, stock, bar of pie) read as the nearest type it
 * does; settings a file leaves at Excel's defaults are left out of the model
 * as Automatic, as a chart made in Sheets has them.
 */

const LABEL_POS_IN = invert(LABEL_POS_OUT);
const TICK_IN = invert(TICK_OUT);
const TICK_LABEL_IN = invert(TICK_LABEL_OUT);
const TRENDLINE_IN = invert(TRENDLINE_OUT);
const LEGEND_IN: Record<string, LegendPosition> = {
  r: 'right',
  l: 'left',
  t: 'top',
  b: 'bottom',
  tr: 'topRight',
};

/** A CT_Boolean child: `val` defaults to true when the element is there, `absent` when it isn't. */
const flag = (parent: Element | undefined, name: string, absent = false) => {
  const element = kid(parent, name);
  return element ? boolAttr(element, 'val', true) : absent;
};
const valOf = (parent: Element | undefined, name: string) => attr(kid(parent, name), 'val');
const numOf = (parent: Element | undefined, name: string) => numAttr(kid(parent, name), 'val');

/** Text properties' font (`c:txPr`'s first paragraph's defaults). */
const txPrFont = (parent: Element | undefined) =>
  readRunProps(kidAt(parent, 'txPr', 'p', 'pPr', 'defRPr'));

function readCache(element: Element | undefined): (number | string | null)[] {
  const count = numOf(element, 'ptCount') ?? 0;
  const values: (number | string | null)[] = Array.from({ length: count }, () => null);
  const numeric = element?.localName.startsWith('num') ?? false;
  for (const pt of kids(element, 'pt')) {
    const idx = numAttr(pt, 'idx') ?? -1;
    if (idx < 0 || idx >= count) continue;
    const raw = textOf(kid(pt, 'v'));
    const value = numeric ? Number(raw) : raw;
    values[idx] = numeric && !Number.isFinite(value) ? null : value;
  }
  return values;
}

/** Whether a reference points at a sheet of this workbook (or no sheet), so it can be read live. */
function readable(workbook: Workbook, ref: string): boolean {
  const first = ref.replace(/^[(=]+/, '').split(',')[0] ?? '';
  const parsed = parseSheetA1(first);
  if (!parsed) return false;
  return parsed.sheet === undefined || Boolean(sheetByName(workbook, parsed.sheet));
}

/** A data element (`c:val`, `c:cat`...) as a reference, or the values the file holds. */
function readData(element: Element | undefined, workbook: Workbook): ChartData | undefined {
  if (!element) return undefined;
  const source = kids(element).find((k) =>
    ['numRef', 'strRef', 'multiLvlStrRef', 'numLit', 'strLit'].includes(k.localName),
  );
  if (!source) return undefined;
  const ref = textOf(kid(source, 'f')).trim();
  const cacheElement =
    kid(source, 'numCache') ??
    kid(source, 'strCache') ??
    kidAt(source, 'multiLvlStrCache', 'lvl') ??
    (source.localName.endsWith('Lit') ? source : undefined);
  const formatCode = textOf(kid(cacheElement, 'formatCode')) || undefined;
  const data: ChartData = {};
  if (ref) data.ref = ref;
  // The cache stands in for cells that aren't in the workbook (another file's).
  if (!ref || !readable(workbook, ref)) {
    data.literal = readCache(cacheElement);
    if (formatCode && formatCode !== 'General') data.formatCode = formatCode;
  }
  return data;
}

function readRich(rich: Element): { text: string; font?: ChartTitle['font'] } {
  const paragraphs = kids(rich, 'p');
  const text = paragraphs
    .map((p) =>
      kids(p)
        .filter((k) => k.localName === 'r' || k.localName === 'fld')
        .map((r) => textOf(kid(r, 't')))
        .join(''),
    )
    .join('\n');
  const first = paragraphs[0];
  const font =
    readRunProps(kid(kids(first, 'r')[0], 'rPr')) ?? readRunProps(kidAt(first, 'pPr', 'defRPr'));
  return font ? { text, font } : { text };
}

function readTitle(element: Element | undefined): ChartTitle | undefined {
  if (!element) return undefined;
  const title: ChartTitle = {};
  const tx = kid(element, 'tx');
  const ref = textOf(kidAt(tx, 'strRef', 'f')).trim();
  const rich = kid(tx, 'rich');
  if (ref) title.ref = ref;
  else if (rich) Object.assign(title, readRich(rich));
  if (!title.font) {
    const font = txPrFont(element);
    if (font) title.font = font;
  }
  if (flag(element, 'overlay')) title.overlay = true;
  return title;
}

function readLabels(element: Element | undefined): DataLabels | undefined {
  if (!element || flag(element, 'delete')) return undefined;
  const labels: DataLabels = {};
  if (flag(element, 'showVal')) labels.showValue = true;
  if (flag(element, 'showCatName')) labels.showCategory = true;
  if (flag(element, 'showSerName')) labels.showSeriesName = true;
  if (flag(element, 'showPercent')) labels.showPercent = true;
  if (flag(element, 'showBubbleSize')) labels.showBubbleSize = true;
  if (!Object.keys(labels).length) return undefined;
  if (flag(element, 'showLegendKey')) labels.showLegendKey = true;
  const position = LABEL_POS_IN[valOf(element, 'dLblPos') ?? ''];
  if (position) labels.position = position;
  const format = kid(element, 'numFmt');
  if (format && !boolAttr(format, 'sourceLinked', false))
    labels.numberFormat = attr(format, 'formatCode') ?? 'General';
  const separator = kid(element, 'separator');
  if (separator) labels.separator = textOf(separator);
  const font = txPrFont(element);
  if (font) labels.font = font;
  return labels;
}

function readMarker(element: Element | undefined): ChartMarker | undefined {
  if (!element) return undefined;
  const symbol = valOf(element, 'symbol') as MarkerSymbol | null;
  const marker: ChartMarker = {
    symbol: symbol && MARKER_SYMBOLS.includes(symbol) ? symbol : 'auto',
  };
  const size = numOf(element, 'size');
  if (size !== undefined) marker.size = size;
  const format = readSpPr(kid(element, 'spPr'));
  if (format?.fill) marker.fill = format.fill;
  if (format?.line) marker.line = format.line;
  return marker;
}

function readTrendline(element: Element): Trendline | undefined {
  const type = TRENDLINE_IN[valOf(element, 'trendlineType') ?? ''];
  if (!type) return undefined;
  const trend: Trendline = { type };
  const name = kid(element, 'name');
  if (name) trend.name = textOf(name);
  const line = readSpPr(kid(element, 'spPr'))?.line;
  if (line) trend.line = line;
  const order = numOf(element, 'order');
  if (type === 'polynomial' && order !== undefined) trend.order = order;
  const period = numOf(element, 'period');
  if (type === 'movingAverage' && period !== undefined) trend.period = period;
  for (const key of ['forward', 'backward', 'intercept'] as const) {
    const value = numOf(element, key);
    if (value !== undefined) trend[key] = value;
  }
  if (flag(element, 'dispRSqr')) trend.displayRSquared = true;
  if (flag(element, 'dispEq')) trend.displayEquation = true;
  return trend;
}

function readPoint(element: Element): PointFormat {
  const point: PointFormat = {
    index: numOf(element, 'idx') ?? 0,
    format: readSpPr(kid(element, 'spPr')) ?? {},
  };
  const explosion = numOf(element, 'explosion');
  if (explosion !== undefined) point.explosion = explosion;
  return point;
}

interface ReadSeries {
  order: number;
  series: ChartSeries;
}

function readSeries(element: Element, type: ChartType, workbook: Workbook): ReadSeries {
  const xy = isXYType(type);
  const series: ChartSeries = {
    values: readData(kid(element, xy ? 'yVal' : 'val'), workbook) ?? { literal: [] },
  };
  const tx = kid(element, 'tx');
  const nameRef = textOf(kidAt(tx, 'strRef', 'f')).trim();
  if (nameRef) series.name = { ref: nameRef };
  else if (kid(tx, 'v')) series.name = { text: textOf(kid(tx, 'v')) };
  const categories = readData(kid(element, xy ? 'xVal' : 'cat'), workbook);
  if (categories) series.categories = categories;
  const sizes = readData(kid(element, 'bubbleSize'), workbook);
  if (sizes && type === 'bubble') series.bubbleSizes = sizes;
  const format = readSpPr(kid(element, 'spPr'));
  if (format) series.format = format;
  const marker = readMarker(kid(element, 'marker'));
  if (marker) series.marker = marker;
  if (flag(element, 'smooth')) series.smooth = true;
  if (flag(element, 'invertIfNegative')) series.invertIfNegative = true;
  const explosion = numOf(element, 'explosion');
  if (explosion !== undefined && isPieType(type)) series.explosion = explosion;
  const points = kids(element, 'dPt').map(readPoint);
  if (points.length) series.points = points;
  const labels = readLabels(kid(element, 'dLbls'));
  if (labels) series.dataLabels = labels;
  const trendlines = kids(element, 'trendline')
    .map(readTrendline)
    .filter((t): t is Trendline => Boolean(t));
  if (trendlines.length) series.trendlines = trendlines;
  return { order: numOf(element, 'order') ?? numOf(element, 'idx') ?? 0, series };
}

interface ReadGroup {
  element: Element;
  type: ChartType;
  axisIds: number[];
}

function groupType(element: Element): ChartType {
  const type = GROUP_TYPES[element.localName] ?? 'column';
  return type === 'column' && valOf(element, 'barDir') === 'bar' ? 'bar' : type;
}

function groupingOf(group: ReadGroup): ChartGrouping {
  const value = valOf(group.element, 'grouping');
  if (group.type === 'column' || group.type === 'bar')
    return value === 'stacked' || value === 'percentStacked' || value === 'standard'
      ? value
      : 'clustered';
  if (group.type === 'line' || group.type === 'area')
    return value === 'stacked' || value === 'percentStacked' ? value : 'standard';
  return 'standard';
}

/** An axis element read into the model, but for `crosses`, which its perpendicular axis holds. */
function readAxis(element: Element | undefined, fallback: ChartAxis): ChartAxis {
  if (!element) return { ...fallback, visible: false };
  const scaling = kid(element, 'scaling');
  const axis: ChartAxis = {
    visible: !flag(element, 'delete'),
    majorGridlines: Boolean(kid(element, 'majorGridlines')),
    minorGridlines: Boolean(kid(element, 'minorGridlines')),
    reversed: valOf(scaling, 'orientation') === 'maxMin',
    majorTickMark: TICK_IN[valOf(element, 'majorTickMark') ?? 'cross'] ?? 'cross',
    minorTickMark: TICK_IN[valOf(element, 'minorTickMark') ?? 'cross'] ?? 'cross',
    labelPosition: TICK_LABEL_IN[valOf(element, 'tickLblPos') ?? 'nextTo'] ?? 'nextTo',
    crosses: 'autoZero',
  };
  const title = readTitle(kid(element, 'title'));
  if (title) axis.title = title;
  for (const key of ['min', 'max', 'logBase'] as const) {
    const value = numOf(scaling, key);
    if (value !== undefined) axis[key] = value;
  }
  for (const key of ['majorUnit', 'minorUnit'] as const) {
    const value = numOf(element, key);
    if (value !== undefined) axis[key] = value;
  }
  const format = kid(element, 'numFmt');
  if (format && !boolAttr(format, 'sourceLinked', false))
    axis.numberFormat = attr(format, 'formatCode') ?? 'General';
  const gridlines = readLine(kidAt(element, 'majorGridlines', 'spPr', 'ln'));
  if (gridlines) axis.gridlines = gridlines;
  const line = readLine(kidAt(element, 'spPr', 'ln'));
  if (line) axis.line = line;
  const font = txPrFont(element);
  if (font) axis.font = font;
  if (element.localName === 'dateAx') axis.kind = 'date';
  else if (element.localName === 'catAx' && !flag(element, 'auto', true)) axis.kind = 'text';
  const units = kid(element, 'dispUnits');
  const builtIn = valOf(units, 'builtInUnit');
  const unit = builtIn ? BUILT_IN_UNITS[builtIn] : numOf(units, 'custUnit');
  if (unit) axis.displayUnits = unit;
  return axis;
}

/** Where an axis element says it crosses the other: the other axis' `crosses` in the model. */
function crossesOf(element: Element | undefined): ChartAxis['crosses'] {
  const at = numOf(element, 'crossesAt');
  if (at !== undefined) return at;
  const value = valOf(element, 'crosses');
  return value === 'min' || value === 'max' ? value : 'autoZero';
}

interface AxisPair {
  category?: Element;
  value?: Element;
}

/** A group's two axes, told apart: the category (or X) axis and the value (or Y) axis. */
function axisPair(ids: readonly number[], axes: Map<number, Element>, xy: boolean): AxisPair {
  const found = ids.map((id) => axes.get(id)).filter((a): a is Element => Boolean(a));
  if (!xy)
    return {
      category: found.find((a) => a.localName !== 'valAx'),
      value: found.find((a) => a.localName === 'valAx'),
    };
  const horizontal = (a: Element) => ['b', 't'].includes(valOf(a, 'axPos') ?? '');
  const x = found.find(horizontal) ?? found[0];
  return { category: x, value: found.find((a) => a !== x) };
}

const noMarker = (s: ChartSeries) =>
  s.marker?.symbol === 'none' && !s.marker.size && !s.marker.fill && !s.marker.line;

function stripMarkers(series: ChartSeries[]) {
  for (const s of series) if (noMarker(s)) delete s.marker;
}

/** Excel's way of writing chart subtypes (markers off, lines off) read back as the model's settings. */
function readSubtypes(chart: Chart, groups: readonly ReadGroup[]) {
  const ofType = (type: ChartType) => chart.series.filter((s) => (s.type ?? chart.type) === type);
  const lines = ofType('line');
  if (lines.length && !lines.every(noMarker)) {
    if (chart.type === 'line') chart.markers = true;
  } else stripMarkers(lines);

  const scatter = groups.find((g) => g.type === 'scatter');
  if (scatter) {
    const series = ofType('scatter');
    let style = (valOf(scatter.element, 'scatterStyle') ?? 'lineMarker') as ScatterStyle | 'none';
    if (style === 'none' || style === 'marker') style = 'lineMarker';
    const noLines = series.length > 0 && series.every((s) => s.format?.line?.none);
    const allSmooth = series.length > 0 && series.every((s) => s.smooth);
    if (series.length && series.every(noMarker)) style = allSmooth ? 'smooth' : 'line';
    else if (noLines) style = 'marker';
    else if (style === 'lineMarker' && allSmooth) style = 'smoothMarker';
    if (style === 'line' || style === 'smooth') stripMarkers(series);
    if (style === 'marker')
      for (const s of series) {
        if (s.format) delete s.format.line;
        if (s.format && !Object.keys(s.format).length) delete s.format;
      }
    const smooth = style.startsWith('smooth');
    for (const s of series) if (Boolean(s.smooth) === smooth) delete s.smooth;
    if (chart.type === 'scatter') chart.scatterStyle = style;
  }

  const radar = groups.find((g) => g.type === 'radar');
  if (radar && chart.type === 'radar') {
    const series = ofType('radar');
    const style = valOf(radar.element, 'radarStyle');
    if (style === 'filled') chart.radarStyle = 'filled';
    else if (style === 'standard' || (series.length && series.every(noMarker))) {
      chart.radarStyle = 'standard';
      stripMarkers(series);
    } else chart.radarStyle = 'marker';
  }
}

/** The group-level settings the model keeps on the chart, at their defaults left out. */
function readGroupSettings(chart: Chart, groups: readonly ReadGroup[]) {
  for (const group of groups) {
    const { element, type } = group;
    const vary = kid(element, 'varyColors');
    if (type === chart.type && vary && boolAttr(vary, 'val', true) !== isPieType(type))
      chart.varyColors = boolAttr(vary, 'val', true);
    if ((type === 'column' || type === 'bar') && chart.gapWidth === undefined) {
      const gap = numOf(element, 'gapWidth') ?? 150;
      if (gap !== (chartStyle(chart.style).gapWidth ?? 150)) chart.gapWidth = gap;
      const stacked = groupingOf(group) === 'stacked' || groupingOf(group) === 'percentStacked';
      const overlap = numOf(element, 'overlap') ?? 0;
      if (overlap !== (stacked ? 100 : 0)) chart.overlap = overlap;
    }
    if (isPieType(type)) {
      const angle = numOf(element, 'firstSliceAng') ?? 0;
      if (angle) chart.firstSliceAngle = angle;
      const hole = numOf(element, 'holeSize');
      if (type === 'doughnut' && hole !== undefined && hole !== 75) chart.holeSize = hole;
    }
    if (type === 'bubble') {
      const scale = numOf(element, 'bubbleScale') ?? 100;
      if (scale !== 100) chart.bubbleScale = scale;
    }
  }
}

function readLegend(element: Element | undefined): ChartLegend | null {
  if (!element) return null;
  const legend: ChartLegend = {
    position: LEGEND_IN[valOf(element, 'legendPos') ?? 'r'] ?? 'right',
  };
  if (flag(element, 'overlay')) legend.overlay = true;
  const format = readSpPr(kid(element, 'spPr'));
  if (format) legend.format = format;
  const font = txPrFont(element);
  if (font) legend.font = font;
  return legend;
}

function readStyle(root: Element): Pick<Chart, 'style' | 'colors'> {
  const ext = findAll(root, 'ext').find((e) => attr(e, 'uri') === STYLE_EXT_URI);
  const saved = kid(ext, 'chartStyle');
  const style = numAttr(saved, 'style') ?? 1;
  const colors = COLOR_SCHEMES.find((s) => s.id === attr(saved, 'colors'))?.id ?? 'colorful1';
  return { style, colors };
}

export interface ChartPlacement {
  id: number;
  name: string;
  anchor: DrawingAnchor;
}

/** The chart in a chart part, placed as its drawing anchor says; null when it holds none Sheets can draw. */
export function readChartPart(
  root: Element,
  placement: ChartPlacement,
  workbook: Workbook,
): Chart | null {
  const chartElement = kid(root, 'chart');
  const plotArea = kid(chartElement, 'plotArea');
  const groups: ReadGroup[] = kids(plotArea)
    .filter((k) => GROUP_TYPES[k.localName])
    .map((element) => ({
      element,
      type: groupType(element),
      axisIds: kids(element, 'axId').map((a) => numAttr(a, 'val') ?? 0),
    }));
  const first = groups[0];
  if (!first) return null;
  const axes = new Map<number, Element>();
  for (const axis of kids(plotArea).filter((k) => /^(cat|val|date|ser)Ax$/.test(k.localName)))
    axes.set(numOf(axis, 'axId') ?? 0, axis);

  const primaryIds = first.axisIds;
  const read: (ReadSeries & { type: ChartType; secondary: boolean })[] = [];
  for (const group of groups) {
    const secondary =
      !isPieType(group.type) &&
      !isPieType(first.type) &&
      group.axisIds.some((id) => !primaryIds.includes(id));
    for (const ser of kids(group.element, 'ser'))
      read.push({ ...readSeries(ser, group.type, workbook), type: group.type, secondary });
  }
  read.sort((a, b) => a.order - b.order);
  const combo = groups.some((g) => g.type !== first.type);

  const xy = isXYType(first.type);
  const fallbackCategory = xy
    ? { ...createAxis('value'), majorGridlines: true }
    : createAxis('category');
  const primary = axisPair(primaryIds, axes, xy);
  const chart: Chart = {
    ...placement,
    type: first.type,
    grouping: groupingOf(first),
    series: read.map(({ series, type, secondary }) => ({
      ...series,
      ...(combo && type !== first.type ? { type } : {}),
      ...(secondary ? { secondary: true } : {}),
    })),
    categoryAxis: readAxis(primary.category, fallbackCategory),
    valueAxis: readAxis(primary.value, createAxis('value')),
    ...readStyle(root),
    plotVisibleOnly: flag(chartElement, 'plotVisOnly', true),
    emptyCells:
      (['gap', 'zero', 'span'] as EmptyCells[]).find(
        (v) =>
          v ===
          (kid(chartElement, 'dispBlanksAs')
            ? (valOf(chartElement, 'dispBlanksAs') ?? 'zero')
            : 'gap'),
      ) ?? 'gap',
  };
  chart.valueAxis.crosses = crossesOf(primary.category);
  chart.categoryAxis.crosses = crossesOf(primary.value);
  if (!primary.category && !primary.value && isPieType(first.type)) {
    chart.categoryAxis = createAxis('category');
    chart.valueAxis = createAxis('value');
  }

  // Columns sit between tick marks and areas on them, unless the file says otherwise.
  const between = valOf(primary.value, 'crossBetween');
  const areaOnly = groups.every((g) => g.type === 'area');
  if (!xy && between === 'between' && areaOnly) chart.categoryAxis.between = true;
  if (!xy && between === 'midCat' && !areaOnly) chart.categoryAxis.between = false;

  const secondaryGroup = groups.find((g) => g.axisIds.some((id) => !primaryIds.includes(id)));
  if (secondaryGroup && read.some((r) => r.secondary)) {
    const pair = axisPair(secondaryGroup.axisIds, axes, isXYType(secondaryGroup.type));
    chart.secondaryValueAxis = readAxis(pair.value, {
      ...createAxis('value'),
      majorGridlines: false,
    });
    chart.secondaryValueAxis.crosses = crossesOf(pair.category);
    if (pair.category && !flag(pair.category, 'delete')) {
      chart.secondaryCategoryAxis = readAxis(pair.category, createAxis('category'));
      chart.secondaryCategoryAxis.crosses = crossesOf(pair.value);
    }
  }

  const titleElement = kid(chartElement, 'title');
  if (titleElement) chart.title = readTitle(titleElement);
  else
    chart.title = !flag(chartElement, 'autoTitleDeleted') && chart.series.length === 1 ? {} : null;
  chart.legend = readLegend(kid(chartElement, 'legend'));

  readGroupSettings(chart, groups);
  readSubtypes(chart, groups);
  const labels = readLabels(kid(first.element, 'dLbls'));
  if (labels) chart.dataLabels = labels;

  const chartArea = readSpPr(kid(root, 'spPr'));
  if (chartArea) chart.chartArea = chartArea;
  const plot = readSpPr(kid(plotArea, 'spPr'));
  if (plot) chart.plotArea = plot;
  const font = txPrFont(root);
  if (font) chart.font = font;
  if (!flag(root, 'roundedCorners', true)) delete chart.roundedCorners;
  else chart.roundedCorners = true;
  return chart;
}
