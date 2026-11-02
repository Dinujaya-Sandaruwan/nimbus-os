import { formatValue } from '../../../shared/format/numberFormat';
import type { Chart } from '../../../shared/model/charts';
import { scaleFraction, scaleTicks, valueAxisScale, type AxisScale } from '../axisScale';
import type { ResolvedChart } from '../resolve';
import { clip } from './axisLabels';
import { crisp } from './cartesian';
import { linePath } from './lines';
import type { ChartPaint } from './paint';
import { polar } from './pie';
import { lineHeight, textWidth } from './textMetrics';
import { pointTip, seriesTip } from './tips';
import type { Mark, Plotted, Rect } from './types';

/**
 * Radar charts: a spoke per category clockwise from 12 o'clock, values
 * out from the centre on one scale, and a web of gridlines at its ticks.
 */

export interface RadarLayout extends Plotted {
  plot: Rect;
  scale: AxisScale;
  /** Painted over the series: the value axis' labels and the categories. */
  front: Mark[];
}

const n = (v: number) => String(Math.round(v * 100) / 100);

export function radarMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  inner: Rect,
): RadarLayout {
  const count = Math.max(1, data.categories.length);
  const catFont = paint.font(chart.categoryAxis.font);
  const valFont = paint.font(chart.valueAxis.font);
  const showCats = chart.categoryAxis.visible && chart.categoryAxis.labelPosition !== 'none';
  const widest = showCats
    ? Math.max(0, ...data.categories.map((c) => Math.min(textWidth(c, catFont.size), 90)))
    : 0;
  const room = showCats ? Math.max(widest * 0.6, lineHeight(catFont.size)) + 6 : 4;
  const radius = Math.max(4, Math.min(inner.width, inner.height) / 2 - room);
  const cx = inner.x + inner.width / 2;
  const cy = inner.y + inner.height / 2;
  const plot = { x: cx - radius, y: cy - radius, width: radius * 2, height: radius * 2 };

  const values = data.series.flatMap((s) => s.values).filter((v) => v !== null);
  const axis = chart.valueAxis;
  const scale = valueAxisScale(
    values.length ? Math.min(...values) : 0,
    values.length ? Math.max(...values) : 1,
    {
      length: radius,
      min: axis.min,
      max: axis.max,
      majorUnit: axis.majorUnit,
      minorUnit: axis.minorUnit,
    },
  );
  const at = (i: number, value: number) =>
    polar(cx, cy, radius * Math.max(0, scaleFraction(scale, value)), (i * 360) / count);
  const back: Mark[] = [
    {
      type: 'rect',
      ...plot,
      fill: paint.plotFill.color ?? 'transparent',
      opacity: paint.plotFill.opacity,
      part: { kind: 'plotArea' },
      tooltip: ['Plot Area'],
    },
  ];
  const ticks = scaleTicks(scale);
  if (axis.majorGridlines)
    back.push({
      type: 'path',
      d: ticks
        .filter((t) => t > scale.min)
        .map(
          (t) =>
            linePath(
              Array.from({ length: count }, (_, i) => at(i, t)),
              false,
            ) + 'Z',
        )
        .join(''),
      fill: null,
      stroke: paint.gridline,
      strokeWidth: 1,
      part: { kind: 'gridlines', axis: 'value' },
      tooltip: ['Radar (Value) Axis Major Gridlines'],
    });
  if (chart.categoryAxis.visible || chart.categoryAxis.majorGridlines)
    back.push({
      type: 'path',
      d: Array.from({ length: count }, (_, i) => {
        const end = polar(cx, cy, radius, (i * 360) / count);
        return `M${n(cx)},${n(cy)}L${n(end.x)},${n(end.y)}`;
      }).join(''),
      fill: null,
      stroke: paint.gridline,
      strokeWidth: 1,
      part: { kind: 'axis', axis: 'category' },
      tooltip: ['Category Axis'],
    });

  const front: Mark[] = [];
  if (axis.visible && axis.labelPosition !== 'none') {
    const code = axis.numberFormat ?? data.series[0]?.formatCode ?? 'General';
    for (const t of ticks)
      front.push({
        type: 'text',
        lines: [formatValue(t, code).text],
        x: crisp(cx) - 4,
        y: at(0, t).y,
        size: valFont.size,
        color: valFont.color,
        anchor: 'end',
        baseline: 'middle',
        part: { kind: 'axis', axis: 'value' },
        tooltip: ['Radar (Value) Axis'],
      });
  }
  if (showCats)
    data.categories.forEach((label, i) => {
      const angle = (i * 360) / count;
      const p = polar(cx, cy, radius + 6, angle);
      const sin = Math.sin((angle * Math.PI) / 180);
      const cos = Math.cos((angle * Math.PI) / 180);
      front.push({
        type: 'text',
        lines: [clip(label, catFont.size, 90)],
        x: p.x,
        y: p.y,
        size: catFont.size,
        color: catFont.color,
        anchor: Math.abs(sin) < 0.1 ? 'middle' : sin > 0 ? 'start' : 'end',
        baseline: Math.abs(cos) < 0.1 ? 'middle' : cos > 0 ? 'bottom' : 'top',
        part: { kind: 'axis', axis: 'category' },
        tooltip: ['Category Axis'],
      });
    });

  const out: RadarLayout = { plot, scale, marks: back, points: [], front };
  const filled = chart.radarStyle === 'filled';
  const markers: Mark[] = [];
  data.series.forEach((series, index) => {
    const pts = series.values.map((v, i) => (v === null ? null : { i, v, ...at(i, v) }));
    const placed = pts.filter((p) => p !== null);
    if (!placed.length) return;
    const d = `${linePath(placed, false)}Z`;
    if (filled) {
      const fill = paint.seriesFill(index);
      const outline = paint.seriesOutline(index);
      out.marks.push({
        type: 'path',
        d,
        fill: fill.color,
        fillOpacity: fill.opacity,
        stroke: outline.color,
        strokeWidth: outline.width,
        part: { kind: 'series', series: index },
        tooltip: seriesTip(series),
      });
    } else {
      const line = paint.seriesLine(index);
      out.marks.push({
        type: 'path',
        d,
        fill: null,
        stroke: line.color,
        strokeWidth: line.width,
        dash: line.dash,
        part: { kind: 'series', series: index },
        tooltip: seriesTip(series),
      });
    }
    for (const p of placed) {
      const marker = filled ? null : paint.marker(index, p.i, series.values.length);
      const part = { kind: 'series' as const, series: index, point: p.i };
      const tooltip = pointTip(data, series, p.i, p.v);
      markers.push(
        marker
          ? { ...marker, type: 'marker', x: p.x, y: p.y, part, tooltip }
          : {
              type: 'marker',
              symbol: 'circle',
              x: p.x,
              y: p.y,
              size: 10,
              fill: 'transparent',
              stroke: null,
              part,
              tooltip,
            },
      );
      const a = ((p.i * 360) / count) * (Math.PI / 180);
      out.points.push({
        series: index,
        point: p.i,
        value: p.v,
        x: p.x,
        y: p.y,
        out: { dx: Math.sin(a), dy: -Math.cos(a) },
      });
    }
  });
  out.marks.push(...markers);
  return out;
}
