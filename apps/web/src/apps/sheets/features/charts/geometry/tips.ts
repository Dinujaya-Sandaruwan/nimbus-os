import { formatValue } from '../../../shared/format/numberFormat';
import type { ResolvedChart, ResolvedSeries } from '../resolve';

/**
 * Hover text for a chart's points, worded as Excel's chart tips are:
 * the series and point on the first line, the value below.
 */

const options = (data: ResolvedChart) => ({ dateSystem: data.date1904 ? 1904 : 1900 }) as const;

/** A value as the series' cells show it. */
export function valueText(data: ResolvedChart, series: ResolvedSeries, value: number): string {
  return formatValue(value, series.formatCode, options(data)).text;
}

/** An X value (a scatter chart's) as its cells show it. */
export function xText(data: ResolvedChart, series: ResolvedSeries, x: number): string {
  return formatValue(x, series.categoryFormat, options(data)).text;
}

/** The label of point `point`: the series' own category, else the chart's. */
export function categoryOf(data: ResolvedChart, series: ResolvedSeries, point: number): string {
  return series.categories[point] ?? data.categories[point] ?? String(point + 1);
}

/** `Series "Sales" Point "Jan"` / `Value: 120`. */
export function pointTip(
  data: ResolvedChart,
  series: ResolvedSeries,
  point: number,
  value: number,
): string[] {
  return [
    `Series "${series.name}" Point "${categoryOf(data, series, point)}"`,
    `Value: ${valueText(data, series, value)}`,
  ];
}

/** A slice's tip: its value and its share of the pie. */
export function sliceTip(
  data: ResolvedChart,
  series: ResolvedSeries,
  point: number,
  value: number,
  share: number,
): string[] {
  return [
    `Series "${series.name}" Point "${categoryOf(data, series, point)}"`,
    `Value: ${valueText(data, series, value)} (${String(Math.round(share * 100))}%)`,
  ];
}

/** A scatter point's tip, with its (X, Y) and, on a bubble chart, its size. */
export function xyTip(
  data: ResolvedChart,
  series: ResolvedSeries,
  x: number,
  y: number,
  size?: number,
): string[] {
  const xs = xText(data, series, x);
  const tip = [`Series "${series.name}" Point "${xs}"`, `(${xs}, ${valueText(data, series, y)})`];
  if (size !== undefined) tip.push(`Size: ${formatValue(size, 'General').text}`);
  return tip;
}

/** A whole series', as hovering a line or area between points shows. */
export function seriesTip(series: ResolvedSeries): string[] {
  return [`Series "${series.name}"`];
}
