import {
  seriesType,
  type Chart,
  type ChartAxis,
  type ChartFont,
  type ChartSeries,
  type ChartTitle,
  type DataLabels,
  type ShapeFormat,
  type Trendline,
} from '../../shared/model/charts';
import type { AxisId, ChartPart } from './geometry';

/**
 * The Format pane's reading and writing of a chart part: its fill and
 * line, its text, and the options of the axis, series, labels, title or
 * trendline it is.
 */

/** The chart's key for an axis part. */
export const axisKey = (axis: AxisId) =>
  axis === 'category' ? 'categoryAxis' : axis === 'value' ? 'valueAxis' : 'secondaryValueAxis';

/** What Fill & Line offers for a part: fill and border, a line alone, or nothing. */
export function shapeKind(chart: Chart, part: ChartPart): 'shape' | 'line' | 'none' {
  switch (part.kind) {
    case 'chartArea':
    case 'plotArea':
      return 'shape';
    case 'legend':
      return part.series === undefined ? 'shape' : 'none';
    case 'axis':
    case 'gridlines':
    case 'trendline':
      return 'line';
    case 'series': {
      const series = chart.series[part.series];
      if (!series) return 'none';
      const type = seriesType(chart, series);
      const lined =
        type === 'line' ||
        type === 'scatter' ||
        (type === 'radar' && chart.radarStyle !== 'filled');
      return lined ? 'line' : 'shape';
    }
    default:
      return 'none';
  }
}

/** A part's fill and line (a line-only part has `line` alone). */
export function partShape(chart: Chart, part: ChartPart): ShapeFormat {
  switch (part.kind) {
    case 'chartArea':
      return chart.chartArea ?? {};
    case 'plotArea':
      return chart.plotArea ?? {};
    case 'legend':
      return chart.legend?.format ?? {};
    case 'axis':
      return { line: chart[axisKey(part.axis)]?.line };
    case 'gridlines':
      return { line: chart[axisKey(part.axis)]?.gridlines };
    case 'trendline':
      return { line: chart.series[part.series]?.trendlines?.[part.index]?.line };
    case 'series': {
      const series = chart.series[part.series];
      if (part.point !== undefined)
        return series?.points?.find((p) => p.index === part.point)?.format ?? series?.format ?? {};
      return series?.format ?? {};
    }
    default:
      return {};
  }
}

const without = <T extends object, K extends keyof T>(
  object: T,
  key: K,
  value: T[K] | undefined,
) => {
  const { [key]: _old, ...rest } = object;
  return (value === undefined ? rest : { ...rest, [key]: value }) as T;
};

const empty = (format: ShapeFormat) => !format.fill && !format.line;

/** The chart with a part's fill and line set; an empty format goes back to Automatic. */
export function setPartShape(chart: Chart, part: ChartPart, format: ShapeFormat): Chart {
  const shape = empty(format) ? undefined : format;
  switch (part.kind) {
    case 'chartArea':
      return without(chart, 'chartArea', shape);
    case 'plotArea':
      return without(chart, 'plotArea', shape);
    case 'legend':
      return chart.legend ? { ...chart, legend: without(chart.legend, 'format', shape) } : chart;
    case 'axis':
      return patchAxis(chart, part.axis, { line: format.line });
    case 'gridlines':
      return patchAxis(chart, part.axis, { gridlines: format.line });
    case 'trendline':
      return patchTrendline(chart, part.series, part.index, { line: format.line });
    case 'series': {
      const series = chart.series[part.series];
      if (!series) return chart;
      if (part.point === undefined) return patchSeries(chart, part.series, { format: shape });
      const points = (series.points ?? []).filter((p) => p.index !== part.point);
      const old = series.points?.find((p) => p.index === part.point);
      if (shape || old?.explosion !== undefined)
        points.push({ ...old, index: part.point, format: shape ?? {} });
      points.sort((a, b) => a.index - b.index);
      return patchSeries(chart, part.series, { points: points.length ? points : undefined });
    }
    default:
      return chart;
  }
}

/** A part's text formatting, where it has text. */
export function partFont(chart: Chart, part: ChartPart): ChartFont | undefined {
  switch (part.kind) {
    case 'chartArea':
      return chart.font;
    case 'title':
      return chart.title?.font;
    case 'legend':
      return chart.legend?.font;
    case 'axis':
      return chart[axisKey(part.axis)]?.font;
    case 'axisTitle':
      return chart[axisKey(part.axis)]?.title?.font;
    case 'dataLabels':
      return labelsOf(chart, part.series).font;
    default:
      return undefined;
  }
}

/** Whether the pane offers Text Options (font) for a part. */
export function hasText(part: ChartPart): boolean {
  return ['chartArea', 'title', 'legend', 'axis', 'axisTitle', 'dataLabels'].includes(part.kind);
}

/** The chart with a part's text formatting patched. */
export function setPartFont(chart: Chart, part: ChartPart, patch: ChartFont): Chart {
  const merge = (font: ChartFont | undefined) => ({ ...font, ...patch });
  switch (part.kind) {
    case 'chartArea':
      return { ...chart, font: merge(chart.font) };
    case 'title':
      return { ...chart, title: { ...chart.title, font: merge(chart.title?.font) } };
    case 'legend':
      return chart.legend
        ? { ...chart, legend: { ...chart.legend, font: merge(chart.legend.font) } }
        : chart;
    case 'axis':
      return patchAxis(chart, part.axis, { font: merge(chart[axisKey(part.axis)]?.font) });
    case 'axisTitle': {
      const title = chart[axisKey(part.axis)]?.title;
      return patchAxis(chart, part.axis, { title: { ...title, font: merge(title?.font) } });
    }
    case 'dataLabels':
      return patchLabels(chart, part.series, { font: merge(labelsOf(chart, part.series).font) });
    default:
      return chart;
  }
}

/** The chart with fields of one axis changed; an undefined field goes back to automatic. */
export function patchAxis(chart: Chart, axis: AxisId, patch: Partial<ChartAxis>): Chart {
  const key = axisKey(axis);
  const current = chart[key];
  if (!current) return chart;
  let next: ChartAxis = { ...current };
  for (const [field, value] of Object.entries(patch) as [keyof ChartAxis, unknown][])
    next = without(next, field, value as never);
  return { ...chart, [key]: next };
}

/** The chart with fields of series `index` changed; undefined removes a field. */
export function patchSeries(chart: Chart, index: number, patch: Partial<ChartSeries>): Chart {
  return {
    ...chart,
    series: chart.series.map((s, i) => {
      if (i !== index) return s;
      let next: ChartSeries = { ...s };
      for (const [field, value] of Object.entries(patch) as [keyof ChartSeries, unknown][])
        next = without(next, field, value as never);
      return next;
    }),
  };
}

/** A series' data labels: its own, or the chart's it shares. */
export function labelsOf(chart: Chart, series: number): DataLabels {
  return chart.series[series]?.dataLabels ?? chart.dataLabels ?? {};
}

/** The chart with a series' data labels patched (they become the series' own). */
export function patchLabels(chart: Chart, series: number, patch: Partial<DataLabels>): Chart {
  let labels: DataLabels = { ...labelsOf(chart, series) };
  for (const [field, value] of Object.entries(patch) as [keyof DataLabels, unknown][])
    labels = without(labels, field, value as never);
  return patchSeries(chart, series, { dataLabels: labels });
}

/** The chart with one trendline's fields changed. */
export function patchTrendline(
  chart: Chart,
  series: number,
  index: number,
  patch: Partial<Trendline>,
): Chart {
  const lines = chart.series[series]?.trendlines;
  const line = lines?.[index];
  if (!lines || !line) return chart;
  let next: Trendline = { ...line };
  for (const [field, value] of Object.entries(patch) as [keyof Trendline, unknown][])
    next = without(next, field, value as never);
  return patchSeries(chart, series, { trendlines: lines.map((t, i) => (i === index ? next : t)) });
}

/** The chart with its title (or an axis title) patched. */
export function patchTitle(chart: Chart, part: ChartPart, patch: Partial<ChartTitle>): Chart {
  const merge = (title: ChartTitle | null | undefined) => {
    let next: ChartTitle = { ...title };
    for (const [field, value] of Object.entries(patch) as [keyof ChartTitle, unknown][])
      next = without(next, field, value as never);
    return next;
  };
  if (part.kind === 'title') return { ...chart, title: merge(chart.title) };
  if (part.kind === 'axisTitle')
    return patchAxis(chart, part.axis, { title: merge(chart[axisKey(part.axis)]?.title) });
  return chart;
}

/** The Format pane's title for a part, as "Format Data Series". */
export function paneTitle(part: ChartPart): string {
  switch (part.kind) {
    case 'chartArea':
      return 'Format Chart Area';
    case 'plotArea':
      return 'Format Plot Area';
    case 'title':
      return 'Format Chart Title';
    case 'legend':
      return part.series === undefined ? 'Format Legend' : 'Format Legend Entry';
    case 'axis':
      return 'Format Axis';
    case 'axisTitle':
      return 'Format Axis Title';
    case 'gridlines':
      return 'Format Major Gridlines';
    case 'series':
      return part.point === undefined ? 'Format Data Series' : 'Format Data Point';
    case 'dataLabels':
      return part.point === undefined ? 'Format Data Labels' : 'Format Data Label';
    case 'trendline':
      return 'Format Trendline';
  }
}
