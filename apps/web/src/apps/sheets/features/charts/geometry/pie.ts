import type { Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import type { ChartPaint } from './paint';
import { sliceTip } from './tips';
import type { Plotted, Rect } from './types';

/**
 * Pies and doughnuts. Slices run clockwise from 12 o'clock (turned by the
 * first slice's angle), sized by their share of the absolute total; a
 * pie shows its first series only, a doughnut a ring per series with the
 * first innermost.
 */

const f = (v: number) => String(Math.round(v * 100) / 100);

/** A point on a circle, with angles in degrees clockwise from 12 o'clock. */
export function polar(cx: number, cy: number, r: number, degrees: number) {
  const a = (degrees * Math.PI) / 180;
  return { x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) };
}

/** The outline of a slice (or ring segment, with `inner` above zero). */
export function slicePath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  start: number,
  end: number,
): string {
  const sweep = end - start;
  if (sweep >= 359.999) {
    // A whole circle: two half arcs, as one arc can't end where it starts.
    const ring = (r: number, reverse: boolean) => {
      const s = reverse ? 0 : 1;
      return `M${f(cx)},${f(cy - r)}A${f(r)},${f(r)} 0 1 ${String(s)} ${f(cx)},${f(cy + r)}A${f(r)},${f(r)} 0 1 ${String(s)} ${f(cx)},${f(cy - r)}Z`;
    };
    return ring(outer, false) + (inner > 0 ? ring(inner, true) : '');
  }
  const large = sweep > 180 ? 1 : 0;
  const o0 = polar(cx, cy, outer, start);
  const o1 = polar(cx, cy, outer, end);
  let d = `M${f(o0.x)},${f(o0.y)}A${f(outer)},${f(outer)} 0 ${String(large)} 1 ${f(o1.x)},${f(o1.y)}`;
  if (inner > 0) {
    const i1 = polar(cx, cy, inner, end);
    const i0 = polar(cx, cy, inner, start);
    d += `L${f(i1.x)},${f(i1.y)}A${f(inner)},${f(inner)} 0 ${String(large)} 0 ${f(i0.x)},${f(i0.y)}`;
  } else d += `L${f(cx)},${f(cy)}`;
  return `${d}Z`;
}

/** How far a point is pulled out of the pie, as a percentage of the radius. */
function explosionOf(chart: Chart, series: number, point: number): number {
  const spec = chart.series[series];
  return spec?.points?.find((p) => p.index === point)?.explosion ?? spec?.explosion ?? 0;
}

export interface PieLayout extends Plotted {
  plot: Rect;
}

/** Lays out a pie or doughnut in `inner`, leaving `labelRoom` round it for outside labels. */
export function pieMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  inner: Rect,
  labelRoom = 0,
): PieLayout {
  const doughnut = chart.type === 'doughnut';
  const shown = doughnut ? data.series : data.series.slice(0, 1);
  let maxExplosion = 0;
  shown.forEach((series, s) =>
    series.values.forEach((_, i) => {
      maxExplosion = Math.max(maxExplosion, explosionOf(chart, s, i));
    }),
  );
  const side = Math.max(4, Math.min(inner.width, inner.height) - 2 * labelRoom);
  const radius = side / 2 / (1 + maxExplosion / 100);
  const cx = inner.x + inner.width / 2;
  const cy = inner.y + inner.height / 2;
  const plot = { x: cx - side / 2, y: cy - side / 2, width: side, height: side };
  const out: PieLayout = {
    plot,
    marks: [
      {
        type: 'rect',
        ...plot,
        fill: paint.plotFill.color ?? 'transparent',
        opacity: paint.plotFill.opacity,
        stroke: paint.plotBorder.color,
        strokeWidth: paint.plotBorder.width,
        part: { kind: 'plotArea' },
        tooltip: ['Plot Area'],
      },
    ],
    points: [],
  };
  const hole = doughnut ? (radius * (chart.holeSize ?? 75)) / 100 : 0;
  const ring = (radius - hole) / Math.max(1, shown.length);
  const first = chart.firstSliceAngle ?? 0;

  shown.forEach((series, s) => {
    const values = series.values.map((v) => Math.abs(v ?? 0));
    const total = values.reduce((sum, v) => sum + v, 0);
    if (total <= 0) return;
    const r0 = doughnut ? hole + s * ring : 0;
    const r1 = doughnut ? hole + (s + 1) * ring : radius;
    let angle = first;
    values.forEach((value, i) => {
      const share = value / total;
      const start = angle;
      const end = angle + share * 360;
      angle = end;
      const raw = series.values[i];
      if (raw === null || raw === undefined || value === 0) return;
      const mid = (start + end) / 2;
      const pull = (explosionOf(chart, s, i) / 100) * radius;
      const centre = polar(cx, cy, pull, mid);
      const fill = paint.seriesFill(s, i, values.length);
      const outline = paint.seriesOutline(s, i, values.length);
      out.marks.push({
        type: 'path',
        d: slicePath(centre.x, centre.y, r0, r1, start, end),
        fill: fill.color,
        fillOpacity: fill.opacity,
        stroke: outline.color,
        strokeWidth: outline.width,
        part: { kind: 'series', series: s, point: i },
        tooltip: sliceTip(data, series, i, raw, share),
      });
      const label = polar(centre.x, centre.y, doughnut ? (r0 + r1) / 2 : r1 * 0.6, mid);
      const a = (mid * Math.PI) / 180;
      out.points.push({
        series: s,
        point: i,
        value: raw,
        ...label,
        percent: share,
        out: { dx: Math.sin(a), dy: -Math.cos(a) },
        slice: { start, end, inner: r0, outer: r1, cx: centre.x, cy: centre.y },
      });
    });
  });
  return out;
}
