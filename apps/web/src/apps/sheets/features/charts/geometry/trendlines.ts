import type { Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { fitTrendline, rSquaredText } from '../trendline';
import { xValuesOf, type CartesianLayout, type ValueAxisId } from './cartesian';
import { linePath } from './lines';
import { dashArray, type ChartPaint } from './paint';
import { pt } from './textMetrics';
import type { Mark } from './types';

/**
 * Trendlines drawn over their series: the fitted curve across the data
 * (and forward or backward as far as the forecast asks), dotted in the
 * series' colour, with the equation and R² beside its end when shown.
 */

const SAMPLES = 64;

export function trendlineMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
): Mark[] {
  const marks: Mark[] = [];
  chart.series.forEach((spec, index) => {
    const series = data.series[index];
    if (!series || !spec.trendlines?.length) return;
    const axis: ValueAxisId = spec.secondary ? 'secondaryValue' : 'value';
    // Category charts fit against 1, 2, 3... (dates on a date axis); scatter charts against X.
    const xs = layout.xy
      ? xValuesOf(series).map((x) => x ?? NaN)
      : series.values.map((_, i) => (layout.dates ? (series.xValues[i] ?? NaN) : i + 1));
    const catOf = (x: number) => {
      if (layout.xy) return layout.catPixel(x);
      if (layout.dates) return layout.catPixel(layout.dates.slotOf(x));
      return layout.catPixel(x - 1);
    };
    const point = (x: number, y: number) => layout.at(catOf(x), layout.valuePixel(axis, y));
    const finite = xs.filter((x) => Number.isFinite(x));
    if (!finite.length) return;
    const lo = Math.min(...finite);
    const hi = Math.max(...finite);

    spec.trendlines.forEach((trend, t) => {
      const fit = fitTrendline(trend, xs, series.values);
      if (!fit) return;
      let path: { x: number; y: number }[];
      if (fit.points) path = fit.points.map((p) => point(p.x, p.y));
      else {
        const from = lo - (trend.backward ?? 0);
        const to = hi + (trend.forward ?? 0);
        const steps = trend.type === 'linear' ? 1 : SAMPLES;
        path = [];
        for (let k = 0; k <= steps; k++) {
          const x = from + ((to - from) * k) / steps;
          const y = fit.at(x);
          if (Number.isFinite(y)) path.push(point(x, y));
        }
      }
      if (path.length < 2) return;
      const width = pt(trend.line?.width ?? 1.5);
      const color = trend.line?.color
        ? paint.hex(trend.line.color)
        : (paint.seriesLine(index).color ?? paint.hex(paint.autoColor(index)));
      const part = { kind: 'trendline' as const, series: index, index: t };
      const tooltip = [`Series "${series.name}" Trendline ${String(t + 1)}`];
      if (!trend.line?.none)
        marks.push({
          type: 'path',
          d: linePath(path, false),
          fill: null,
          stroke: color,
          strokeWidth: width,
          dash: dashArray(trend.line?.dash ?? 'squareDot', width),
          part,
          tooltip,
          clip: true,
        });
      const runs: { text: string; superscript?: boolean }[][] = [];
      if (trend.displayEquation && fit.equation.length) runs.push(fit.equation);
      if (trend.displayRSquared && Number.isFinite(fit.rSquared))
        runs.push([{ text: rSquaredText(fit) }]);
      const end = path[path.length - 1];
      if (runs.length && end) {
        const font = paint.font(undefined, 9);
        marks.push({
          type: 'text',
          lines: runs.map((parts) => parts.map((p) => p.text).join('')),
          runs,
          x: Math.min(end.x, layout.plot.x + layout.plot.width) - 4,
          y: Math.max(end.y - 8, layout.plot.y + 2),
          size: font.size,
          color: font.color,
          anchor: 'end',
          baseline: 'bottom',
          part,
          tooltip: [`Series "${series.name}" Trendline ${String(t + 1)} Label`],
        });
      }
    });
  });
  return marks;
}
