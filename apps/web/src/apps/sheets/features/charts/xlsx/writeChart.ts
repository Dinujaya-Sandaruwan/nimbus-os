import type {
  Chart,
  ChartAxis,
  ChartData,
  ChartFont,
  ChartLegend,
  ChartMarker,
  ChartSeries,
  ChartTitle,
  ChartType,
  DataLabels,
  PointFormat,
  Trendline,
} from '../../../shared/model/charts';
import { isPieType, isXYType, seriesType } from '../../../shared/model/charts';
import type { Workbook } from '../../../shared/model/workbook';
import { NS_A } from '../../../shared/ooxml/drawing';
import { lineXml, runPropsXml, spPrXml } from '../../../shared/ooxml/dml';
import { el, part, text, type Markup } from '../../../shared/ooxml/xml';
import { chartStyle } from '../chartStyles';
import { labelPositionsFor } from '../elementOptions';
import { groupingFor } from '../geometry/groups';
import { resolveChart, type ResolvedChart, type ResolvedSeries } from '../resolve';
import {
  AXIS_IDS,
  BUILT_IN_UNITS,
  LABEL_POS_OUT,
  NS_C,
  NS_SHEETS_CHART,
  STYLE_EXT_URI,
  TICK_LABEL_OUT,
  TICK_OUT,
  TRENDLINE_OUT,
} from './chartXml';

/**
 * A chart as its `.xlsx` part, `c:chartSpace`, in the element order the
 * schema demands. References are written with the values they read now
 * (the caches other programs draw from); what the model leaves Automatic
 * is left out so Excel applies its own.
 */

const val = (name: string, value: string | number | boolean | undefined) =>
  value === undefined ? null : el(`c:${name}`, { val: value });

const cache = (kind: 'num' | 'str', values: readonly (string | number | null)[], format?: string) =>
  el(
    `c:${kind}Cache`,
    {},
    kind === 'num' && el('c:formatCode', {}, text(format ?? 'General')),
    el('c:ptCount', { val: values.length }),
    values.map((value, idx) =>
      value === null || value === ''
        ? null
        : el('c:pt', { idx }, el('c:v', {}, text(String(value)))),
    ),
  );

/** Whether values read as numbers throughout, so a cache of numbers holds them. */
const allNumbers = (values: readonly (number | null)[], labels: readonly string[]) =>
  values.length > 0 && values.every((v, i) => v !== null || labels[i] === '');

/** A series' data element (`c:val`, `c:cat`, `c:xVal`...), its reference and cache. */
function dataXml(
  name: string,
  data: ChartData | undefined,
  numbers: readonly (number | null)[],
  labels: readonly string[] | null,
  format: string,
): Markup {
  if (!data) return null;
  const values = labels === null || allNumbers(numbers, labels) ? numbers : labels;
  const kind = values === numbers ? 'num' : 'str';
  if (!data.ref) {
    const literal = data.literal ?? [];
    const numericLiteral = literal.every((v) => typeof v === 'number' || v === null);
    const litKind = numericLiteral ? 'num' : 'str';
    return el(
      `c:${name}`,
      {},
      el(
        `c:${litKind}Lit`,
        {},
        litKind === 'num' && el('c:formatCode', {}, text(data.formatCode ?? 'General')),
        el('c:ptCount', { val: literal.length }),
        literal.map((value, idx) =>
          value === null ? null : el('c:pt', { idx }, el('c:v', {}, text(String(value)))),
        ),
      ),
    );
  }
  return el(
    `c:${name}`,
    {},
    el(`c:${kind}Ref`, {}, el('c:f', {}, text(data.ref)), cache(kind, values, format)),
  );
}

/** Text properties for a part's font; nothing when it has none. */
function txPrXml(font: ChartFont | undefined, rotation?: number): Markup {
  if (!font && rotation === undefined) return null;
  return el(
    'c:txPr',
    {},
    el('a:bodyPr', { rot: rotation }),
    el('a:lstStyle'),
    el(
      'a:p',
      {},
      el('a:pPr', {}, runPropsXml('a:defRPr', font)),
      el('a:endParaRPr', { lang: 'en-US' }),
    ),
  );
}

/** A title: typed text as rich text, a cell's as a reference, or Excel's automatic one. */
function titleXml(title: ChartTitle, resolved?: string): string {
  let tx: Markup = null;
  if (title.ref)
    tx = el(
      'c:tx',
      {},
      el('c:strRef', {}, el('c:f', {}, text(title.ref)), cache('str', [resolved ?? ''])),
    );
  else if (title.text !== undefined)
    tx = el(
      'c:tx',
      {},
      el(
        'c:rich',
        {},
        el('a:bodyPr'),
        el('a:lstStyle'),
        title.text
          .split('\n')
          .map((line) =>
            el(
              'a:p',
              {},
              el('a:pPr', {}, runPropsXml('a:defRPr', title.font)),
              el(
                'a:r',
                {},
                runPropsXml('a:rPr', title.font, { lang: 'en-US' }),
                el('a:t', {}, text(line)),
              ),
            ),
          ),
      ),
    );
  return el(
    'c:title',
    {},
    tx,
    val('overlay', Boolean(title.overlay)),
    title.text === undefined && txPrXml(title.font),
  );
}

function numFmtXml(format: string | undefined): Markup {
  return format === undefined ? null : el('c:numFmt', { formatCode: format, sourceLinked: 0 });
}

function labelsXml(labels: DataLabels | undefined, chart: Chart, type: ChartType): Markup {
  if (!labels) return null;
  const allowed = labelPositionsFor({ ...chart, type }).map(([position]) => position);
  const position =
    labels.position && allowed.includes(labels.position) ? labels.position : undefined;
  return el(
    'c:dLbls',
    {},
    numFmtXml(labels.numberFormat),
    el('c:spPr', {}, el('a:noFill'), el('a:ln', {}, el('a:noFill'))),
    txPrXml(labels.font),
    position && val('dLblPos', LABEL_POS_OUT[position]),
    val('showLegendKey', Boolean(labels.showLegendKey)),
    val('showVal', Boolean(labels.showValue)),
    val('showCatName', Boolean(labels.showCategory)),
    val('showSerName', Boolean(labels.showSeriesName)),
    val('showPercent', Boolean(labels.showPercent)),
    val('showBubbleSize', Boolean(labels.showBubbleSize)),
    labels.separator !== undefined && el('c:separator', {}, text(labels.separator)),
    isPieType(type) && val('showLeaderLines', true),
  );
}

function markerXml(marker: ChartMarker | undefined, hideByDefault: boolean): Markup {
  if (!marker) return hideByDefault ? el('c:marker', {}, val('symbol', 'none')) : null;
  return el(
    'c:marker',
    {},
    val('symbol', marker.symbol),
    marker.size !== undefined && val('size', Math.max(2, Math.min(72, Math.round(marker.size)))),
    spPrXml({ fill: marker.fill, line: marker.line }),
  );
}

function trendlineXml(trend: Trendline): string {
  return el(
    'c:trendline',
    {},
    trend.name !== undefined && el('c:name', {}, text(trend.name)),
    spPrXml({ line: trend.line }),
    val('trendlineType', TRENDLINE_OUT[trend.type]),
    trend.type === 'polynomial' && val('order', trend.order ?? 2),
    trend.type === 'movingAverage' && val('period', trend.period ?? 2),
    val('forward', trend.forward),
    val('backward', trend.backward),
    val('intercept', trend.intercept),
    val('dispRSqr', Boolean(trend.displayRSquared)),
    val('dispEq', Boolean(trend.displayEquation)),
  );
}

function pointXml(point: PointFormat, type: ChartType): string {
  return el(
    'c:dPt',
    {},
    val('idx', point.index),
    (type === 'column' || type === 'bar' || type === 'bubble') && val('invertIfNegative', false),
    type === 'bubble' && val('bubble3D', false),
    point.explosion !== undefined && val('explosion', point.explosion),
    spPrXml(point.format),
  );
}

interface WriteOptions {
  chart: Chart;
  type: ChartType;
  data: ResolvedSeries | undefined;
}

function seriesXml(
  series: ChartSeries,
  index: number,
  { chart, type, data }: WriteOptions,
): string {
  const name = series.name?.ref
    ? el(
        'c:tx',
        {},
        el(
          'c:strRef',
          {},
          el('c:f', {}, text(series.name.ref)),
          cache('str', [data?.name ?? '']),
        ),
      )
    : series.name?.text !== undefined &&
      el('c:tx', {}, el('c:v', {}, text(series.name.text)));
  const values = data?.values ?? [];
  const categories = data?.categories ?? [];
  const xValues = data?.xValues ?? [];
  const xy = isXYType(type);
  const format =
    type === 'scatter' && chart.scatterStyle === 'marker' && !series.format?.line
      ? { ...series.format, line: { none: true } }
      : series.format;
  const hideMarkers =
    (type === 'line' && !chart.markers) ||
    (type === 'radar' && (chart.radarStyle ?? 'standard') === 'standard') ||
    (type === 'scatter' && (chart.scatterStyle === 'line' || chart.scatterStyle === 'smooth'));
  const trends = series.trendlines?.map(trendlineXml);
  const categoryData = dataXml(
    xy ? 'xVal' : 'cat',
    series.categories,
    xValues,
    categories,
    data?.categoryFormat ?? 'General',
  );
  const valueData = dataXml(
    xy ? 'yVal' : 'val',
    series.values,
    values,
    null,
    data?.formatCode ?? 'General',
  );
  const smooth =
    type === 'scatter'
      ? Boolean(series.smooth ?? chart.scatterStyle?.startsWith('smooth'))
      : Boolean(series.smooth);
  return el(
    'c:ser',
    {},
    val('idx', index),
    val('order', index),
    name,
    spPrXml(format),
    (type === 'line' || type === 'scatter' || type === 'radar') &&
      markerXml(series.marker, hideMarkers),
    (type === 'column' || type === 'bar' || type === 'bubble') &&
      val('invertIfNegative', Boolean(series.invertIfNegative)),
    isPieType(type) && series.explosion !== undefined && val('explosion', series.explosion),
    series.points?.map((point) => pointXml(point, type)),
    labelsXml(series.dataLabels, chart, type),
    !isPieType(type) && type !== 'radar' && trends,
    categoryData,
    valueData,
    type === 'bubble' &&
      dataXml('bubbleSize', series.bubbleSizes, data?.bubbleSizes ?? [], null, 'General'),
    type === 'bubble' && val('bubble3D', false),
    (type === 'line' || type === 'scatter') && val('smooth', smooth),
  );
}

interface Group {
  type: ChartType;
  secondary: boolean;
  series: number[];
}

/** Series gathered by type and axis, the chart's own type first, as plot area groups. */
function chartGroups(chart: Chart): Group[] {
  const groups: Group[] = [];
  chart.series.forEach((series, index) => {
    const type = seriesType(chart, series);
    const secondary = Boolean(series.secondary) && !isPieType(type);
    let group = groups.find((g) => g.type === type && g.secondary === secondary);
    if (!group) groups.push((group = { type, secondary, series: [] }));
    group.series.push(index);
  });
  if (!groups.length) groups.push({ type: chart.type, secondary: false, series: [] });
  return groups.sort(
    (a, b) =>
      Number(b.type === chart.type && !b.secondary) - Number(a.type === chart.type && !a.secondary),
  );
}

function groupXml(chart: Chart, group: Group, data: ResolvedChart): string {
  const { type } = group;
  const grouping = groupingFor(chart, type);
  const ids = group.secondary
    ? [AXIS_IDS.secondaryCategory, AXIS_IDS.secondaryValue]
    : [AXIS_IDS.category, AXIS_IDS.value];
  const axIds = isPieType(type) ? null : ids.map((id) => val('axId', id));
  const series = group.series.map((index) => {
    const s = chart.series[index];
    return s ? seriesXml(s, index, { chart, type, data: data.series[index] }) : null;
  });
  const labels = group.secondary ? null : labelsXml(chart.dataLabels, chart, type);
  const vary = val('varyColors', chart.varyColors ?? isPieType(type));
  const stacked = grouping === 'stacked' || grouping === 'percentStacked';
  switch (type) {
    case 'column':
    case 'bar':
      return el(
        'c:barChart',
        {},
        val('barDir', type === 'bar' ? 'bar' : 'col'),
        val('grouping', grouping === 'standard' ? 'clustered' : grouping),
        vary,
        series,
        labels,
        val('gapWidth', chart.gapWidth ?? chartStyle(chart.style).gapWidth ?? 150),
        val('overlap', stacked ? 100 : (chart.overlap ?? 0)),
        axIds,
      );
    case 'line':
      return el(
        'c:lineChart',
        {},
        val('grouping', grouping === 'clustered' ? 'standard' : grouping),
        vary,
        series,
        labels,
        val('marker', true),
        axIds,
      );
    case 'area':
      return el(
        'c:areaChart',
        {},
        val('grouping', grouping === 'clustered' ? 'standard' : grouping),
        vary,
        series,
        labels,
        axIds,
      );
    case 'pie':
      return el(
        'c:pieChart',
        {},
        vary,
        series,
        labels,
        val('firstSliceAng', chart.firstSliceAngle ?? 0),
      );
    case 'doughnut':
      return el(
        'c:doughnutChart',
        {},
        vary,
        series,
        labels,
        val('firstSliceAng', chart.firstSliceAngle ?? 0),
        val('holeSize', chart.holeSize ?? 75),
      );
    case 'scatter':
      return el(
        'c:scatterChart',
        {},
        val(
          'scatterStyle',
          chart.scatterStyle === 'marker' ? 'lineMarker' : (chart.scatterStyle ?? 'lineMarker'),
        ),
        vary,
        series,
        labels,
        axIds,
      );
    case 'bubble':
      return el(
        'c:bubbleChart',
        {},
        vary,
        series,
        labels,
        val('bubble3D', false),
        val('bubbleScale', chart.bubbleScale ?? 100),
        val('showNegBubbles', false),
        axIds,
      );
    case 'radar':
      return el(
        'c:radarChart',
        {},
        val('radarStyle', chart.radarStyle === 'filled' ? 'filled' : 'marker'),
        vary,
        series,
        labels,
        axIds,
      );
  }
}

const crossesXml = (crosses: ChartAxis['crosses']) =>
  typeof crosses === 'number' ? val('crossesAt', crosses) : val('crosses', crosses ?? 'autoZero');

function displayUnitsXml(units: number | undefined): Markup {
  if (!units) return null;
  const builtIn = Object.entries(BUILT_IN_UNITS).find(([, value]) => value === units)?.[0];
  return el('c:dispUnits', {}, builtIn ? val('builtInUnit', builtIn) : val('custUnit', units));
}

interface AxisSpec {
  tag: 'catAx' | 'valAx' | 'dateAx';
  id: number;
  cross: number;
  axis: ChartAxis;
  /** Where the perpendicular axis crosses this one: the other axis' `crosses` in the model. */
  crosses: ChartAxis['crosses'];
  position: 'b' | 'l' | 'r' | 't';
  crossBetween?: 'between' | 'midCat';
}

function axisXml({ tag, id, cross, axis, crosses, position, crossBetween }: AxisSpec): string {
  const values = tag === 'valAx';
  const gridline = (on: boolean, name: string) =>
    on && el(`c:${name}`, {}, axis.gridlines && el('c:spPr', {}, lineXml(axis.gridlines)));
  return el(
    `c:${tag}`,
    {},
    val('axId', id),
    el(
      'c:scaling',
      {},
      values && axis.logBase !== undefined && val('logBase', axis.logBase),
      val('orientation', axis.reversed ? 'maxMin' : 'minMax'),
      tag !== 'catAx' && val('max', axis.max),
      tag !== 'catAx' && val('min', axis.min),
    ),
    val('delete', !axis.visible),
    val('axPos', position),
    gridline(axis.majorGridlines, 'majorGridlines'),
    gridline(axis.minorGridlines, 'minorGridlines'),
    axis.title && titleXml(axis.title),
    el('c:numFmt', {
      formatCode: axis.numberFormat ?? 'General',
      sourceLinked: axis.numberFormat === undefined ? 1 : 0,
    }),
    val('majorTickMark', TICK_OUT[axis.majorTickMark]),
    val('minorTickMark', TICK_OUT[axis.minorTickMark]),
    val('tickLblPos', TICK_LABEL_OUT[axis.labelPosition]),
    axis.line && el('c:spPr', {}, lineXml(axis.line)),
    txPrXml(axis.font),
    val('crossAx', cross),
    crossesXml(crosses),
    values && val('crossBetween', crossBetween ?? 'between'),
    tag !== 'valAx' && val('auto', (axis.kind ?? 'auto') === 'auto'),
    tag === 'catAx' && val('lblAlgn', 'ctr'),
    tag !== 'valAx' && val('lblOffset', 100),
    tag === 'catAx' && val('noMultiLvlLbl', false),
    tag !== 'catAx' && val('majorUnit', axis.majorUnit),
    tag !== 'catAx' && val('minorUnit', axis.minorUnit),
    values && displayUnitsXml(axis.displayUnits),
  );
}

function axesXml(chart: Chart, groups: readonly Group[]): Markup[] {
  const primary = groups.find((g) => !g.secondary) ?? groups[0];
  if (!primary || isPieType(primary.type)) return [];
  const xy = isXYType(primary.type);
  const bar = primary.type === 'bar';
  const area = groups.some((g) => g.type === 'area') && !groups.some((g) => g.type !== 'area');
  const crossBetween =
    xy || chart.categoryAxis.between === false || (chart.categoryAxis.between === undefined && area)
      ? 'midCat'
      : 'between';
  const categoryTag = xy ? 'valAx' : chart.categoryAxis.kind === 'date' ? 'dateAx' : 'catAx';
  const out: Markup[] = [
    axisXml({
      tag: categoryTag,
      id: AXIS_IDS.category,
      cross: AXIS_IDS.value,
      axis: chart.categoryAxis,
      crosses: chart.valueAxis.crosses,
      position: bar ? 'l' : 'b',
      crossBetween,
    }),
    axisXml({
      tag: 'valAx',
      id: AXIS_IDS.value,
      cross: AXIS_IDS.category,
      axis: chart.valueAxis,
      crosses: chart.categoryAxis.crosses,
      position: bar ? 'b' : 'l',
      crossBetween,
    }),
  ];
  if (groups.some((g) => g.secondary)) {
    const secondaryValue = chart.secondaryValueAxis ?? {
      ...chart.valueAxis,
      majorGridlines: false,
    };
    const secondaryCategory = chart.secondaryCategoryAxis ?? {
      ...chart.categoryAxis,
      visible: false,
      title: null,
    };
    out.push(
      axisXml({
        tag: xy ? 'valAx' : 'catAx',
        id: AXIS_IDS.secondaryCategory,
        cross: AXIS_IDS.secondaryValue,
        axis: secondaryCategory,
        crosses: secondaryValue.crosses,
        position: bar ? 'l' : 'b',
        crossBetween,
      }),
      axisXml({
        tag: 'valAx',
        id: AXIS_IDS.secondaryValue,
        cross: AXIS_IDS.secondaryCategory,
        axis: secondaryValue,
        crosses: chart.secondaryCategoryAxis?.crosses ?? 'max',
        position: bar ? 't' : 'r',
        crossBetween,
      }),
    );
  }
  return out;
}

const LEGEND_POS = { right: 'r', left: 'l', top: 't', bottom: 'b', topRight: 'tr' } as const;

function legendXml(legend: ChartLegend): string {
  return el(
    'c:legend',
    {},
    val('legendPos', LEGEND_POS[legend.position]),
    val('overlay', Boolean(legend.overlay)),
    spPrXml(legend.format),
    txPrXml(legend.font),
  );
}

/** The chart part for `chart`, its references read against `workbook`. */
export function chartPartXml(workbook: Workbook, chart: Chart): string {
  const data = resolveChart(workbook, chart);
  const groups = chartGroups(chart);
  return part(
    el(
      'c:chartSpace',
      { 'xmlns:c': NS_C, 'xmlns:a': NS_A },
      val('date1904', workbook.date1904),
      val('lang', 'en-US'),
      val('roundedCorners', Boolean(chart.roundedCorners)),
      el(
        'c:chart',
        {},
        chart.title ? titleXml(chart.title, data.title) : val('autoTitleDeleted', true),
        el(
          'c:plotArea',
          {},
          el('c:layout'),
          groups.map((group) => groupXml(chart, group, data)),
          axesXml(chart, groups),
          spPrXml(chart.plotArea),
        ),
        chart.legend && legendXml(chart.legend),
        val('plotVisOnly', chart.plotVisibleOnly),
        val('dispBlanksAs', chart.emptyCells),
      ),
      spPrXml(chart.chartArea),
      txPrXml(chart.font),
      el(
        'c:extLst',
        {},
        el(
          'c:ext',
          { uri: STYLE_EXT_URI, 'xmlns:ns': NS_SHEETS_CHART },
          el('ns:chartStyle', { style: chart.style, colors: chart.colors }),
        ),
      ),
    ),
  );
}
