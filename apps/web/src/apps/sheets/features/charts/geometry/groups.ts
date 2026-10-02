import {
  seriesType,
  type Chart,
  type ChartGrouping,
  type ChartType,
} from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { stackExtent, stackSeries, type StackedPoint } from '../stacking';

/**
 * A chart's series sorted into the groups Excel draws together: one per
 * chart type and value axis, so a combo's columns cluster among themselves
 * and its lines stack (or not) among theirs.
 */
export interface PlotGroup {
  type: ChartType;
  axis: 'value' | 'secondaryValue';
  grouping: ChartGrouping;
  /** Indices into the chart's (and the resolved data's) series. */
  series: number[];
  /** Where each series' points start and end on the value axis, by series then point. */
  stacked: StackedPoint[][];
}

/** The grouping a series of `type` gets: the chart's own for its main type, the plain one otherwise. */
export function groupingFor(chart: Chart, type: ChartType): ChartGrouping {
  if (type === chart.type) return chart.grouping;
  return type === 'column' || type === 'bar' ? 'clustered' : 'standard';
}

/** Excel paints areas at the back, then columns and bars, then lines. */
const ORDER: Partial<Record<ChartType, number>> = { area: 0, column: 1, bar: 1, line: 2 };

/** The values a series plots: empty cells count as zero on areas, or when the chart says so. */
export function plottedValues(chart: Chart, data: ResolvedChart, index: number): (number | null)[] {
  const values = data.series[index]?.values ?? [];
  const type = chart.series[index] ? seriesType(chart, chart.series[index]) : chart.type;
  if (type === 'area' || chart.emptyCells === 'zero') return values.map((v) => v ?? 0);
  return values;
}

export function plotGroups(chart: Chart, data: ResolvedChart): PlotGroup[] {
  const groups: PlotGroup[] = [];
  chart.series.forEach((series, index) => {
    if (!data.series[index]) return;
    const type = seriesType(chart, series);
    const axis = series.secondary ? 'secondaryValue' : 'value';
    let group = groups.find((g) => g.type === type && g.axis === axis);
    if (!group) {
      group = { type, axis, grouping: groupingFor(chart, type), series: [], stacked: [] };
      groups.push(group);
    }
    group.series.push(index);
  });
  for (const group of groups) {
    const bars = group.type === 'column' || group.type === 'bar';
    group.stacked = stackSeries(
      group.series.map((index) => plottedValues(chart, data, index)),
      group.grouping,
      bars,
    );
  }
  return groups.sort(
    (a, b) =>
      (ORDER[a.type] ?? 3) - (ORDER[b.type] ?? 3) ||
      (a.axis === b.axis ? 0 : a.axis === 'value' ? -1 : 1),
  );
}

/** The lowest and highest values a group reaches: stacks' ends, or the points themselves. */
export function groupExtent(group: PlotGroup): [number, number] {
  if (group.grouping === 'stacked' || group.grouping === 'percentStacked')
    return stackExtent(group.stacked);
  let min = Infinity;
  let max = -Infinity;
  for (const points of group.stacked)
    for (const point of points)
      if (point.value !== null) {
        min = Math.min(min, point.to);
        max = Math.max(max, point.to);
      }
  return [min, max];
}
