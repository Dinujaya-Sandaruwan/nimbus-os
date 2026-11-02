import type { ChartGrouping } from '../../shared/model/charts';

/**
 * Where each point of a group of series lands on the value axis, stacked
 * as Excel stacks them.
 *
 * - Clustered and standard: each point from zero to its value.
 * - Stacked columns and bars: positive values pile up above zero and
 *   negative ones below it, each series from where the last one of its
 *   sign ended.
 * - Stacked lines and areas: running totals, series by series, so a
 *   negative value takes the line back down.
 * - 100% stacked: the same, as fractions of the category's total (of
 *   absolute values, so a column of mixed signs still spans 100%).
 */
export interface StackedPoint {
  /** The value the shape starts from, and the one it reaches. */
  from: number;
  to: number;
  /** The point's own value; null for an empty cell. */
  value: number | null;
}

/**
 * Stacks the values of series (outer array) by category (inner). `bars`
 * stacks each sign separately, as columns and bars do; lines and areas
 * keep one running total.
 */
export function stackSeries(
  series: readonly (readonly (number | null)[])[],
  grouping: ChartGrouping,
  bars: boolean,
): StackedPoint[][] {
  const stacked = grouping === 'stacked' || grouping === 'percentStacked';
  if (!stacked)
    return series.map((values) => values.map((value) => ({ from: 0, to: value ?? 0, value })));

  const count = Math.max(0, ...series.map((values) => values.length));
  const totals = Array.from({ length: count }, (_, i) =>
    series.reduce((sum, values) => sum + Math.abs(values[i] ?? 0), 0),
  );
  const scale = (i: number) =>
    grouping === 'percentStacked' ? (totals[i] ? 1 / (totals[i] ?? 1) : 0) : 1;
  const above = Array.from({ length: count }, () => 0);
  const below = Array.from({ length: count }, () => 0);
  return series.map((values) =>
    values.map((value, i) => {
      const amount = (value ?? 0) * scale(i);
      if (bars && amount < 0) {
        const from = below[i] ?? 0;
        below[i] = from + amount;
        return { from, to: from + amount, value };
      }
      const from = above[i] ?? 0;
      above[i] = from + amount;
      return { from, to: from + amount, value };
    }),
  );
}

/** The lowest and highest values a group's shapes reach; [0, 0] when empty. */
export function stackExtent(stacked: readonly (readonly StackedPoint[])[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const points of stacked)
    for (const point of points) {
      if (point.value === null) continue;
      min = Math.min(min, point.from, point.to);
      max = Math.max(max, point.from, point.to);
    }
  return Number.isFinite(min) ? [min, max] : [0, 0];
}
