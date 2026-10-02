import { formatValue } from '../../../shared/format/numberFormat';
import {
  isPieType,
  seriesType,
  type Chart,
  type DataLabels,
  type LabelPosition,
} from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { groupingFor } from './groups';
import type { ChartPaint } from './paint';
import { polar } from './pie';
import { lineHeight, textWidth } from './textMetrics';
import { categoryOf, xText } from './tips';
import type { Mark, PlottedPoint, TextMark } from './types';

/**
 * Data labels: the value (and, as chosen, the series and category names,
 * a slice's percentage or a bubble's size) next to each point, placed as
 * Excel places them for the chart type.
 */

/** A series' labels: its own, else the chart's; undefined when none show. */
export function labelsFor(chart: Chart, series: number): DataLabels | undefined {
  const labels = chart.series[series]?.dataLabels ?? chart.dataLabels;
  if (!labels) return undefined;
  const shows =
    Boolean(labels.showValue) ||
    Boolean(labels.showCategory) ||
    Boolean(labels.showSeriesName) ||
    Boolean(labels.showPercent) ||
    Boolean(labels.showBubbleSize);
  return shows ? labels : undefined;
}

/** Where a series' labels go when the chart doesn't say: Excel's default for its type. */
export function labelPositionFor(chart: Chart, series: number): LabelPosition {
  const spec = chart.series[series];
  const type = spec ? seriesType(chart, spec) : chart.type;
  if (isPieType(type)) return type === 'pie' ? 'bestFit' : 'center';
  if (type === 'column' || type === 'bar')
    return groupingFor(chart, type) === 'clustered' ? 'outsideEnd' : 'center';
  if (type === 'area') return 'center';
  return 'right';
}

/** The text of one point's label. */
export function labelText(
  chart: Chart,
  data: ResolvedChart,
  labels: DataLabels,
  point: PlottedPoint,
): string {
  const series = data.series[point.series];
  if (!series) return '';
  const options = { dateSystem: data.date1904 ? 1904 : 1900 } as const;
  const parts: string[] = [];
  if (labels.showSeriesName) parts.push(series.name);
  if (labels.showCategory)
    parts.push(
      point.xValue !== undefined
        ? xText(data, series, point.xValue)
        : categoryOf(data, series, point.point),
    );
  if (labels.showValue)
    parts.push(formatValue(point.value, labels.numberFormat ?? series.formatCode, options).text);
  if (labels.showPercent && point.percent !== undefined)
    parts.push(formatValue(point.percent, '0%').text);
  if (labels.showBubbleSize && point.size !== undefined)
    parts.push(formatValue(point.size, 'General').text);
  // Pies put the category on a line of its own when it's shown with the value or percentage.
  const separator =
    labels.separator ?? (isPieType(chart.type) && labels.showCategory ? '\n' : ', ');
  return parts.join(separator);
}

const PAD = 3;

type Placement = Pick<TextMark, 'x' | 'y' | 'anchor' | 'baseline'>;

function beside(x: number, y: number, dx: number, dy: number, gap: number): Placement {
  return {
    x: x + dx * gap,
    y: y + dy * gap,
    anchor: dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle',
    baseline: dy > 0.3 ? 'top' : dy < -0.3 ? 'bottom' : 'middle',
  };
}

function place(
  position: LabelPosition,
  point: PlottedPoint,
  width: number,
  height: number,
): Placement {
  const out = point.out ?? { dx: 0, dy: -1 };
  const { slice, box } = point;
  if (slice) {
    const mid = (slice.start + slice.end) / 2;
    const at = (r: number) => polar(slice.cx, slice.cy, r, mid);
    const thickness = slice.outer - slice.inner;
    const arc = ((slice.end - slice.start) * Math.PI * (slice.inner + thickness * 0.6)) / 180;
    const fits = width < thickness * 0.9 && height < arc * 0.9;
    if (position === 'center' || (position === 'bestFit' && fits)) {
      const p = at(slice.inner ? (slice.inner + slice.outer) / 2 : slice.outer * 0.6);
      return { ...p, anchor: 'middle', baseline: 'middle' };
    }
    if (position === 'insideEnd') {
      const p = at(slice.outer - PAD - Math.max(width, height) / 2);
      return { ...p, anchor: 'middle', baseline: 'middle' };
    }
    const p = at(slice.outer + PAD * 2);
    return beside(p.x, p.y, out.dx, out.dy, 0);
  }
  if (box) {
    const length = Math.abs(out.dx) > 0 ? box.width : box.height;
    const base = { x: point.x - out.dx * length, y: point.y - out.dy * length };
    switch (position) {
      case 'center':
        return {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          anchor: 'middle',
          baseline: 'middle',
        };
      case 'insideEnd':
        return beside(point.x, point.y, -out.dx, -out.dy, PAD);
      case 'insideBase':
        return beside(base.x, base.y, out.dx, out.dy, PAD);
      default:
        return beside(point.x, point.y, out.dx, out.dy, PAD);
    }
  }
  const gap = 6;
  switch (position) {
    case 'left':
      return beside(point.x, point.y, -1, 0, gap);
    case 'above':
      return beside(point.x, point.y, 0, -1, gap);
    case 'below':
      return beside(point.x, point.y, 0, 1, gap);
    case 'center':
      return { x: point.x, y: point.y, anchor: 'middle', baseline: 'middle' };
    default:
      return beside(point.x, point.y, 1, 0, gap);
  }
}

/** Every series' data labels for the points it plotted. */
export function dataLabelMarks(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  points: readonly PlottedPoint[],
): Mark[] {
  const marks: Mark[] = [];
  for (const point of points) {
    const labels = labelsFor(chart, point.series);
    if (!labels) continue;
    const text = labelText(chart, data, labels, point);
    if (!text) continue;
    const font = paint.font(labels.font, 9, paint.style.labelText);
    const lines = text.split('\n');
    const width = Math.max(...lines.map((line) => textWidth(line, font.size)));
    const height = lines.length * lineHeight(font.size);
    const position = labels.position ?? labelPositionFor(chart, point.series);
    const name = data.series[point.series]?.name ?? '';
    marks.push({
      type: 'text',
      lines,
      ...place(position, point, width, height),
      size: font.size,
      color: font.color,
      bold: font.bold,
      italic: font.italic,
      part: { kind: 'dataLabels', series: point.series, point: point.point },
      tooltip: [`Series "${name}" Data Labels`],
    });
  }
  return marks;
}
