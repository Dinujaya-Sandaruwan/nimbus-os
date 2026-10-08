import { isPieType, isXYType, type Chart } from '../../shared/model/charts';
import { axisName, chartTitleText, type AxisId, type ChartPart } from './geometry';
import type { ChartElement } from './editChart';
import type { ResolvedChart } from './resolve';

/**
 * Which part of a chart is selected, as Excel picks it: a first click on
 * a series selects the whole series, a second click on one of its points
 * selects just that point; the same goes for data labels and legend
 * entries.
 */

/** Whether two parts are the same part. */
export function samePart(
  a: ChartPart | null | undefined,
  b: ChartPart | null | undefined,
): boolean {
  if (!a || !b) return a === b;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Whether a mark of `part` belongs to the `selected` part: a whole series
 * takes in its points, the legend its entries.
 */
export function partWithin(part: ChartPart, selected: ChartPart): boolean {
  if (part.kind !== selected.kind) return false;
  const a = part as Record<string, unknown>;
  return Object.entries(selected).every(([key, value]) => a[key] === value);
}

/** The part a click on `clicked` selects, given what's selected now. */
export function nextSelection(current: ChartPart | null, clicked: ChartPart): ChartPart {
  switch (clicked.kind) {
    case 'series':
    case 'dataLabels': {
      const whole = { kind: clicked.kind, series: clicked.series };
      if (clicked.point === undefined || !current) return whole;
      // A second click inside the selected series (or a sibling point) narrows to the point.
      return partWithin(clicked, whole) && partWithin(current, whole) ? clicked : whole;
    }
    case 'legend': {
      const whole: ChartPart = { kind: 'legend' };
      if (clicked.series === undefined && clicked.point === undefined) return whole;
      return current?.kind === 'legend' ? clicked : whole;
    }
    default:
      return clicked;
  }
}

/** What Excel calls a part, as the Format tab's Chart Elements box and the pane's title show it. */
export function partName(chart: Chart, data: ResolvedChart, part: ChartPart): string {
  const series = (index: number) => `Series "${data.series[index]?.name ?? ''}"`;
  const point = (index: number, at: number | undefined) => {
    if (at === undefined) return '';
    const name = data.series[index]?.categories[at];
    return ` Point "${name ?? String(at + 1)}"`;
  };
  switch (part.kind) {
    case 'chartArea':
      return 'Chart Area';
    case 'plotArea':
      return 'Plot Area';
    case 'title':
      return 'Chart Title';
    case 'legend':
      if (part.series === undefined) return 'Legend';
      return part.trendline !== undefined
        ? `Legend Entry ${series(part.series)} Trendline ${String(part.trendline + 1)}`
        : `Legend Entry ${series(part.series)}${point(part.series, part.point)}`;
    case 'axis':
      return axisLabel(chart, part.axis);
    case 'axisTitle':
      return `${axisLabel(chart, part.axis)} Title`;
    case 'gridlines':
      return `${axisLabel(chart, part.axis)} Major Gridlines`;
    case 'series':
      return `${series(part.series)}${point(part.series, part.point)}`;
    case 'dataLabels':
      return `${series(part.series)}${point(part.series, part.point)} Data Labels`;
    case 'trendline':
      return `${series(part.series)} Trendline ${String(part.index + 1)}`;
  }
}

function axisLabel(chart: Chart, axis: AxisId): string {
  if (chart.type === 'radar') return axis === 'category' ? 'Category Axis' : 'Radar (Value) Axis';
  return axisName(chart, axis);
}

/**
 * Every part the chart has, in the order Excel lists them in the Format
 * tab's Chart Elements box (alphabetical, as Excel sorts it).
 */
export function chartElements(
  chart: Chart,
  data: ResolvedChart,
): { part: ChartPart; name: string }[] {
  const parts: ChartPart[] = [{ kind: 'chartArea' }, { kind: 'plotArea' }];
  if (chartTitleText(chart, data) !== null) parts.push({ kind: 'title' });
  if (chart.legend) parts.push({ kind: 'legend' });
  if (!isPieType(chart.type)) {
    const axes: AxisId[] = ['category', 'value'];
    if (!isXYType(chart.type) && chart.series.some((s) => s.secondary)) axes.push('secondaryValue');
    for (const axis of axes) {
      const spec = axisOf(chart, axis);
      if (!spec) continue;
      if (spec.visible) parts.push({ kind: 'axis', axis });
      if (spec.title) parts.push({ kind: 'axisTitle', axis });
      if (spec.majorGridlines) parts.push({ kind: 'gridlines', axis });
    }
  }
  chart.series.forEach((s, index) => {
    parts.push({ kind: 'series', series: index });
    if (s.dataLabels ?? chart.dataLabels) parts.push({ kind: 'dataLabels', series: index });
    s.trendlines?.forEach((_, t) => parts.push({ kind: 'trendline', series: index, index: t }));
  });
  return parts
    .map((part) => ({ part, name: partName(chart, data, part) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The chart's settings for one of its axes. */
export function axisOf(chart: Chart, axis: AxisId) {
  if (axis === 'category') return chart.categoryAxis;
  if (axis === 'value') return chart.valueAxis;
  return chart.secondaryValueAxis;
}

/** The part the Format pane opens at for an element of the "+" fly-out or Add Chart Element. */
export function elementPart(element: ChartElement): ChartPart {
  switch (element) {
    case 'axes':
      return { kind: 'axis', axis: 'value' };
    case 'axisTitles':
      return { kind: 'axisTitle', axis: 'value' };
    case 'chartTitle':
      return { kind: 'title' };
    case 'dataLabels':
      return { kind: 'dataLabels', series: 0 };
    case 'gridlines':
      return { kind: 'gridlines', axis: 'value' };
    case 'legend':
      return { kind: 'legend' };
    case 'trendline':
      return { kind: 'trendline', series: 0, index: 0 };
  }
}
