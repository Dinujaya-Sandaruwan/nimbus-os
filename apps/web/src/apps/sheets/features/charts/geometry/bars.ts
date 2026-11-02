import type { Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import type { CartesianLayout } from './cartesian';
import type { PlotGroup } from './groups';
import type { ChartPaint } from './paint';
import { pointTip } from './tips';
import type { Plotted } from './types';

/**
 * Columns and bars: each category's slot shared among the group's series
 * as Excel shares it, by gap width (the space between clusters, as a
 * percentage of one bar) and overlap (how far neighbouring bars cover
 * each other; 100% for stacks).
 */

export interface BarSlot {
  /** One bar's width, in pixels. */
  width: number;
  /** Where bar `j` of a cluster starts, from the slot's centre. */
  offset: (j: number) => number;
}

/** How a slot of `size` pixels is shared by `count` bars side by side. */
export function barSlot(size: number, count: number, gapWidth: number, overlap: number): BarSlot {
  const g = Math.max(0, gapWidth) / 100;
  const o = Math.max(-1, Math.min(1, overlap / 100));
  const width = size / (count - (count - 1) * o + g);
  return { width, offset: (j) => -size / 2 + (width * g) / 2 + j * width * (1 - o) };
}

export function barMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  layout: CartesianLayout,
  group: PlotGroup,
): Plotted {
  const stacked = group.grouping === 'stacked' || group.grouping === 'percentStacked';
  const gap = chart.gapWidth ?? paint.style.gapWidth ?? 150;
  const overlap = stacked ? 100 : (chart.overlap ?? 0);
  const slot = barSlot(layout.slotSize, stacked ? 1 : group.series.length, gap, overlap);
  // Clusters run the way the categories do: left to right, or up a bar chart.
  const sign = layout.catPixel(1) >= layout.catPixel(0) ? 1 : -1;
  const base = layout.base(group.axis);
  const out: Plotted = { marks: [], points: [] };
  group.series.forEach((index, j) => {
    const series = data.series[index];
    const spec = chart.series[index];
    if (!series) return;
    const points = series.values.length;
    group.stacked[j]?.forEach((point, i) => {
      if (point.value === null) return;
      const at = layout.slotOf(i);
      if (!Number.isFinite(at) || at < 0 || at >= layout.slots) return;
      const c0 = layout.catPixel(at) + sign * slot.offset(stacked ? 0 : j);
      const c1 = c0 + sign * slot.width;
      const v0 = layout.valuePixel(group.axis, stacked ? point.from : base);
      const v1 = layout.valuePixel(group.axis, point.to);
      const fill = paint.seriesFill(index, i, points);
      const outline = paint.seriesOutline(index, i, points);
      const inverted = Boolean(spec?.invertIfNegative) && point.value < 0;
      const across = { lo: Math.min(c0, c1), size: Math.abs(c1 - c0) };
      const along = { lo: Math.min(v0, v1), size: Math.abs(v1 - v0) };
      const box = layout.horizontal
        ? { x: along.lo, y: across.lo, width: along.size, height: across.size }
        : { x: across.lo, y: along.lo, width: across.size, height: along.size };
      out.marks.push({
        type: 'rect',
        ...box,
        fill: inverted ? '#FFFFFF' : fill.color,
        opacity: fill.opacity,
        stroke: inverted ? (fill.color ?? outline.color) : outline.color,
        strokeWidth: inverted ? 0.75 : outline.width,
        part: { kind: 'series', series: index, point: i },
        tooltip: pointTip(data, series, i, point.value),
      });
      const grows = v1 >= v0 ? 1 : -1;
      const end = layout.at((c0 + c1) / 2, v1);
      out.points.push({
        series: index,
        point: i,
        value: point.value,
        ...end,
        box,
        out: layout.horizontal ? { dx: grows, dy: 0 } : { dx: 0, dy: grows },
      });
    });
  });
  return out;
}
