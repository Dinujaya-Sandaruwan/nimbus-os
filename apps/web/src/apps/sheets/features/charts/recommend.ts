import { chartKind, type ChartKind } from './chartKinds';
import type { SeriesLayout } from './detectSeries';
import type { ResolvedChart } from './resolve';

/**
 * Insert > Recommended Charts: the subtypes that suit a range, best first,
 * judged as Excel judges them from the data's shape.
 *
 * - Dates along the categories suggest a line (a trend over time).
 * - One series of positive parts suggests a pie as well as columns.
 * - Long category labels suggest bars, which leave room to read them.
 * - Many categories suggest a line over columns.
 * - Series of very different sizes suggest a column and line combo on two axes.
 * - Numbers on both axes (no text labels) suggest a scatter chart.
 */
export function recommendCharts(layout: SeriesLayout, data: ResolvedChart): ChartKind[] {
  const series = data.series;
  const count = data.categories.length;
  const ids: string[] = [];
  const add = (...more: string[]) => {
    for (const id of more) if (!ids.includes(id)) ids.push(id);
  };
  const values = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const allPositive = values.length > 0 && values.every((v) => v >= 0);
  const longLabels =
    count > 0 && data.categories.reduce((sum, label) => sum + label.length, 0) / count > 12;

  if (layout.categoryKind === 'number' && series.length >= 1 && !layout.headerRow) {
    add('scatter', 'scatterLineMarker');
  }
  if (layout.categoryKind === 'date' || data.dateCategories)
    add('standard-line', 'clustered-column');
  if (series.length > 1) {
    const peaks = series.map((s) => Math.max(0, ...s.values.map((v) => Math.abs(v ?? 0))));
    const big = Math.max(...peaks);
    const small = Math.min(...peaks.filter((p) => p > 0));
    if (big > 0 && small > 0 && big / small >= 10) add('comboColumnLineSecondary');
  }
  if (longLabels) add('clustered-bar');
  if (count > 12) add('standard-line');
  add('clustered-column');
  if (series.length === 1 && allPositive && count > 1 && count <= 10) add('pie');
  if (series.length > 1) add('stacked-column', 'standard-line');
  add('clustered-bar');
  if (series.length === 1 && allPositive && count > 1 && count <= 10) add('doughnut');
  if (series.length > 1 && allPositive) add('percentStacked-column', 'stacked-area');
  if (layout.categoryKind === 'number') add('scatter');
  add('standard-line');
  if (series.length > 2 && count >= 3 && count <= 12) add('radar');

  return ids
    .map(chartKind)
    .filter((kind): kind is ChartKind => kind !== undefined)
    .slice(0, 10);
}
