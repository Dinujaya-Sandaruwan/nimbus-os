import type { Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { xValuesOf, type CartesianLayout } from './cartesian';
import type { PlotGroup } from './groups';
import type { ChartPaint } from './paint';
import { pointTip, seriesTip, xyTip } from './tips';
import type { Mark, MarkerMark, Plotted, PlottedPoint } from './types';

/**
 * Lines, areas, and scatter and bubble charts: series drawn through their
 * points, with markers on them.
 */

interface Point {
  x: number;
  y: number;
}

const n = (v: number) => String(Math.round(v * 100) / 100);

/**
 * A path through `points`, straight or smoothed. Excel's smoothing is a
 * Bézier through each point with handles a sixth of the way to the
 * neighbours (a Catmull-Rom spline), which this follows.
 */
export function linePath(points: readonly Point[], smooth: boolean): string {
  const first = points[0];
  if (!first) return '';
  let d = `M${n(first.x)},${n(first.y)}`;
  for (let i = 1; i < points.length; i++) {
    const p1 = points[i - 1] ?? first;
    const p2 = points[i] ?? first;
    if (!smooth) {
      d += `L${n(p2.x)},${n(p2.y)}`;
      continue;
    }
    const p0 = points[i - 2] ?? p1;
    const p3 = points[i + 1] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${n(c1.x)},${n(c1.y)} ${n(c2.x)},${n(c2.y)} ${n(p2.x)},${n(p2.y)}`;
  }
  return d;
}

/** An invisible target over a point without a marker, so hovering it still shows its tip. */
function hitMarker(x: number, y: number, part: Mark['part'], tooltip: string[]): MarkerMark {
  return {
    type: 'marker',
    symbol: 'circle',
    x,
    y,
    size: 10,
    fill: 'transparent',
    stroke: null,
    part,
    tooltip,
  };
}

/** Breaks a series' points into runs at empty cells, unless the chart spans the gaps. */
function runs(chart: Chart, points: (Point | null)[]): Point[][] {
  const out: Point[][] = [[]];
  for (const point of points) {
    if (point) (out[out.length - 1] ?? []).push(point);
    else if (chart.emptyCells !== 'span') out.push([]);
  }
  return out.filter((run) => run.length > 0);
}

export function lineMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
  group: PlotGroup,
): Plotted {
  const out: Plotted = { marks: [], points: [] };
  const markers: Mark[] = [];
  group.series.forEach((index, j) => {
    const series = data.series[index];
    if (!series) return;
    const count = series.values.length;
    const placed: (Point | null)[] = [];
    group.stacked[j]?.forEach((point, i) => {
      const slot = layout.slotOf(i);
      if (point.value === null || !Number.isFinite(slot)) {
        placed.push(null);
        return;
      }
      const at = layout.at(layout.catPixel(slot), layout.valuePixel(group.axis, point.to));
      placed.push(at);
      const part = { kind: 'series' as const, series: index, point: i };
      const tip = pointTip(data, series, i, point.value);
      const marker = paint.marker(index, i, count);
      markers.push(
        marker
          ? { ...marker, type: 'marker', ...at, part, tooltip: tip }
          : hitMarker(at.x, at.y, part, tip),
      );
      out.points.push({
        series: index,
        point: i,
        value: point.value,
        ...at,
        out: { dx: 0, dy: -1 },
      });
    });
    const line = paint.seriesLine(index);
    const smooth = chart.series[index]?.smooth ?? false;
    const d = runs(chart, placed)
      .map((run) => linePath(run, smooth))
      .join('');
    if (d && line.color)
      out.marks.push({
        type: 'path',
        d,
        fill: null,
        stroke: line.color,
        strokeWidth: line.width,
        dash: line.dash,
        opacity: line.opacity,
        part: { kind: 'series', series: index },
        tooltip: seriesTip(series),
      });
  });
  // Markers go over every line, as Excel paints them.
  out.marks.push(...markers);
  return out;
}

export function areaMarks(
  _chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
  group: PlotGroup,
): Plotted {
  const out: Plotted = { marks: [], points: [] };
  const stacked = group.grouping !== 'standard';
  const base = layout.base(group.axis);
  const hits: Mark[] = [];
  group.series.forEach((index, j) => {
    const series = data.series[index];
    const points = group.stacked[j];
    if (!series || !points) return;
    const top: Point[] = [];
    const bottom: Point[] = [];
    points.forEach((point, i) => {
      const slot = layout.slotOf(i);
      if (!Number.isFinite(slot)) return;
      const c = layout.catPixel(slot);
      const at = layout.at(c, layout.valuePixel(group.axis, point.to));
      top.push(at);
      bottom.push(layout.at(c, layout.valuePixel(group.axis, stacked ? point.from : base)));
      const value = point.value ?? 0;
      hits.push(
        hitMarker(
          at.x,
          at.y,
          { kind: 'series', series: index, point: i },
          pointTip(data, series, i, value),
        ),
      );
      out.points.push({ series: index, point: i, value, ...at, out: { dx: 0, dy: -1 } });
    });
    if (!top.length) return;
    const fill = paint.seriesFill(index);
    const outline = paint.seriesOutline(index);
    const back = [...bottom].reverse().map((p) => `L${n(p.x)},${n(p.y)}`);
    out.marks.push({
      type: 'path',
      d: `${linePath(top, false)}${back.join('')}Z`,
      fill: fill.color,
      fillOpacity: fill.opacity,
      stroke: outline.color,
      strokeWidth: outline.width,
      part: { kind: 'series', series: index },
      tooltip: seriesTip(series),
    });
  });
  out.marks.push(...hits);
  return out;
}

/** Scatter charts: points at (X, Y), joined when the style draws lines. */
export function scatterMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
): Plotted {
  const out: Plotted = { marks: [], points: [] };
  const markers: Mark[] = [];
  const style = chart.scatterStyle ?? 'marker';
  data.series.forEach((series, index) => {
    const xs = xValuesOf(series);
    const count = series.values.length;
    const placed: (Point | null)[] = series.values.map((y, i) => {
      const x = xs[i];
      if (y === null || x === null || x === undefined) return null;
      const at = layout.at(layout.catPixel(x), layout.valuePixel('value', y));
      const part = { kind: 'series' as const, series: index, point: i };
      const tip = xyTip(data, series, x, y);
      const marker = paint.marker(index, i, count);
      markers.push(
        marker
          ? { ...marker, type: 'marker', ...at, part, tooltip: tip }
          : hitMarker(at.x, at.y, part, tip),
      );
      out.points.push({
        series: index,
        point: i,
        value: y,
        xValue: x,
        ...at,
        out: { dx: 0, dy: -1 },
      });
      return at;
    });
    const spec = chart.series[index];
    const drawsLine = style !== 'marker' || Boolean(spec?.format?.line && !spec.format.line.none);
    const line = paint.seriesLine(index);
    if (!drawsLine || !line.color) return;
    const smooth = spec?.smooth ?? style.startsWith('smooth');
    out.marks.push({
      type: 'path',
      d: runs(chart, placed)
        .map((run) => linePath(run, smooth))
        .join(''),
      fill: null,
      stroke: line.color,
      strokeWidth: line.width,
      dash: line.dash,
      opacity: line.opacity,
      part: { kind: 'series', series: index },
      tooltip: seriesTip(series),
    });
  });
  out.marks.push(...markers);
  return out;
}

/**
 * Bubble charts: a circle per point whose area (Excel's default) shows its
 * size; the largest is a quarter of the plot's shorter side across, scaled
 * by the chart's bubble scale.
 */
export function bubbleMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
): Plotted {
  const out: Plotted = { marks: [], points: [] };
  const biggest = Math.max(
    0,
    ...data.series.flatMap((s) => (s.bubbleSizes ?? []).map((v) => v ?? 0)),
  );
  const maxRadius =
    (Math.min(layout.plot.width, layout.plot.height) / 8) * ((chart.bubbleScale ?? 100) / 100);
  const bubbles: (PlottedPoint & { r: number; mark: MarkerMark })[] = [];
  data.series.forEach((series, index) => {
    const xs = xValuesOf(series);
    const count = series.values.length;
    series.values.forEach((y, i) => {
      const x = xs[i];
      const size = series.bubbleSizes?.[i] ?? null;
      if (y === null || x === null || x === undefined || size === null || size <= 0) return;
      const r = biggest > 0 ? Math.sqrt(size / biggest) * maxRadius : 0;
      const at = layout.at(layout.catPixel(x), layout.valuePixel('value', y));
      const fill = paint.seriesFill(index, i, count);
      const outline = paint.seriesOutline(index, i, count);
      bubbles.push({
        series: index,
        point: i,
        value: y,
        xValue: x,
        size,
        ...at,
        r,
        out: { dx: 0, dy: -1 },
        mark: {
          type: 'marker',
          symbol: 'circle',
          ...at,
          size: r * 2,
          fill: fill.color,
          opacity: fill.opacity,
          stroke: outline.color,
          strokeWidth: outline.width,
          part: { kind: 'series', series: index, point: i },
          tooltip: xyTip(data, series, x, y, size),
        },
      });
    });
  });
  for (const { mark, r, ...point } of bubbles) {
    out.marks.push(mark);
    out.points.push({
      ...point,
      box: { x: point.x - r, y: point.y - r, width: r * 2, height: r * 2 },
    });
  }
  return out;
}
