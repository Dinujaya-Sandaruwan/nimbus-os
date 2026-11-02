import { formatValue } from '../../../shared/format/numberFormat';
import {
  createAxis,
  isXYType,
  type Chart,
  type ChartAxis,
  type ChartTitle,
} from '../../../shared/model/charts';
import {
  crossingValue,
  minorTicks,
  scaleFraction,
  scaleTicks,
  valueAxisScale,
  type AxisScale,
} from '../axisScale';
import type { ResolvedChart, ResolvedSeries } from '../resolve';
import { labelAnchor, planHorizontal, planVertical, type LabelPlan } from './axisLabels';
import { dateSlots, type DateSlots } from './dateAxis';
import { groupExtent, plotGroups, type PlotGroup } from './groups';
import type { ChartPaint, Font } from './paint';
import { lineHeight, pt, textWidth } from './textMetrics';
import type { AxisId, Mark, Rect } from './types';

/**
 * The plot area of a chart with axes (columns, bars, lines, areas, and
 * scatter and bubble charts): where its axes, gridlines and labels go,
 * and the mapping from categories and values to pixels that the series
 * are drawn with.
 */

export type ValueAxisId = 'value' | 'secondaryValue';

export interface CartesianLayout {
  plot: Rect;
  /** Bar charts: categories run up the side, values across. */
  horizontal: boolean;
  /** Scatter and bubble charts: the category axis is a value axis of X. */
  xy: boolean;
  groups: PlotGroup[];
  /** Positions along the category axis: one per category, or per day (month, year) on a date axis. */
  slots: number;
  /** Points sit between tick marks (columns) rather than on them (areas). */
  between: boolean;
  dates: DateSlots | null;
  /** The slot a point falls in; NaN when it has no date to place it by. */
  slotOf: (point: number) => number;
  /** Pixels from one slot to the next. */
  slotSize: number;
  /** The pixel along the category axis of a slot's centre, or of an X value. */
  catPixel: (c: number) => number;
  /** The pixel along the value axis of a value. */
  valuePixel: (axis: ValueAxisId, value: number) => number;
  /** A point from a category pixel and a value pixel. */
  at: (cat: number, value: number) => { x: number; y: number };
  /** The value columns grow from: where the category axis crosses. */
  base: (axis: ValueAxisId) => number;
  scales: { value: AxisScale; secondaryValue?: AxisScale; x?: AxisScale };
  /** Plot area and gridlines, painted under the series. */
  back: Mark[];
  /** Axis lines, ticks, labels and titles, painted over them. */
  front: Mark[];
}

/** The name Excel's tooltips and Format pane give an axis. */
export function axisName(chart: Chart, axis: AxisId): string {
  if (isXYType(chart.type))
    return axis === 'category'
      ? 'Horizontal (Value) Axis'
      : `${axis === 'secondaryValue' ? 'Secondary ' : ''}Vertical (Value) Axis`;
  const bars = chart.type === 'bar';
  if (axis === 'category') return `${bars ? 'Vertical' : 'Horizontal'} (Category) Axis`;
  return `${axis === 'secondaryValue' ? 'Secondary ' : ''}${bars ? 'Horizontal' : 'Vertical'} (Value) Axis`;
}

/** A scatter series' X values: its numbers, or 1, 2, 3... when any X is text, as Excel falls back. */
export function xValuesOf(series: ResolvedSeries): (number | null)[] {
  const text = series.xValues.some((x, i) => x === null && (series.categories[i] ?? '') !== '');
  return text ? series.values.map((_, i) => i + 1) : series.xValues;
}

/** Snaps a 1 px line to the pixel grid so it draws crisp. */
export const crisp = (v: number) => Math.round(v - 0.5) + 0.5;

interface AxisRender {
  id: AxisId;
  axis: ChartAxis;
  /** The axis line runs up and down (labels to its left or right). */
  vertical: boolean;
  /** Pixels along the axis of its major and minor tick marks. */
  ticks: number[];
  minor: number[];
  labels: { pos: number; lines: string[] }[];
  rotate: number;
  thickness: number;
  anchor: { at: number; dir: 1 | -1 } | null;
  /** The pixel across where the axis line is drawn. */
  line: number;
  font: Font;
}

const GAP = 4;
const TICK = 4;

function scaleOptions(axis: ChartAxis, length: number, percent: boolean) {
  return {
    length,
    min: axis.min,
    max: axis.max,
    majorUnit: axis.majorUnit,
    minorUnit: axis.minorUnit,
    logBase: axis.logBase,
    percent,
  };
}

function titleText(title: ChartTitle | null | undefined): string | null {
  if (!title) return null;
  return title.text ?? 'Axis Title';
}

/** Lays out the axes of a chart inside `inner`, the space its frame left. */
export function layoutCartesian(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  inner: Rect,
): CartesianLayout {
  const horizontal = chart.type === 'bar';
  const xy = isXYType(chart.type);
  const groups = xy ? [] : plotGroups(chart, data);
  const dateSystem = data.date1904 ? 1904 : 1900;
  const catAxis = chart.categoryAxis;
  const valAxis = chart.valueAxis;
  const secondary = groups.some((g) => g.axis === 'secondaryValue');
  const secAxis: ChartAxis = chart.secondaryValueAxis ?? {
    ...createAxis('value'),
    majorGridlines: false,
  };

  // Category slots: one per category, or a date axis' days (months, years).
  const keySeries = data.series.find((s) => s.xValues.some((x) => x !== null));
  const useDates =
    !xy && catAxis.kind !== 'text' && (catAxis.kind === 'date' || data.dateCategories);
  const dates = useDates && keySeries ? dateSlots(keySeries.xValues, dateSystem) : null;
  const slots = dates ? dates.count : Math.max(1, data.categories.length);
  const slotOf = (point: number) => {
    if (!dates) return point;
    const x = keySeries?.xValues[point];
    return x === null || x === undefined ? NaN : dates.slotOf(x);
  };
  const between = catAxis.between ?? (dates !== null || groups.some((g) => g.type !== 'area'));
  const catFormat = keySeries?.categoryFormat ?? data.series[0]?.categoryFormat ?? 'General';
  const categoryTexts = dates
    ? Array.from(
        { length: slots },
        (_, slot) => formatValue(dates.serialAt(slot), catFormat, { dateSystem }).text,
      )
    : data.categories;

  // Extents and label formats of the value axes.
  const extentOf = (axis: ValueAxisId): [number, number] => {
    if (xy) {
      const values = data.series.flatMap((s) => s.values).filter((v) => v !== null);
      return values.length ? [Math.min(...values), Math.max(...values)] : [0, 0];
    }
    let min = Infinity;
    let max = -Infinity;
    for (const group of groups.filter((g) => g.axis === axis)) {
      const [lo, hi] = groupExtent(group);
      min = Math.min(min, lo);
      max = Math.max(max, hi);
    }
    return [min, max];
  };
  const percentOn = (axis: ValueAxisId) =>
    groups.some((g) => g.axis === axis && g.grouping === 'percentStacked');
  const formatOn = (axis: ValueAxisId, spec: ChartAxis) => {
    if (spec.numberFormat) return spec.numberFormat;
    if (percentOn(axis)) return '0%';
    const first = xy ? 0 : (groups.find((g) => g.axis === axis)?.series[0] ?? 0);
    return data.series[first]?.formatCode ?? 'General';
  };
  const xExtent = (): [number, number] => {
    const xs = data.series.flatMap((s) => xValuesOf(s)).filter((x) => x !== null);
    return xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 1];
  };

  const tickTexts = (scale: AxisScale, spec: ChartAxis, code: string) =>
    scaleTicks(scale).map(
      (v) => formatValue(v / (spec.displayUnits ?? 1), code, { dateSystem }).text,
    );

  /** A value axis' scale for `length` pixels; along a horizontal axis, labels' widths thin it out. */
  const fitScale = (
    spec: ChartAxis,
    extent: [number, number],
    length: number,
    percent: boolean,
    code: string,
    across: boolean,
    size: number,
  ) => {
    let scale = valueAxisScale(extent[0], extent[1], scaleOptions(spec, length, percent));
    if (across && spec.majorUnit === undefined) {
      const widest = Math.max(...tickTexts(scale, spec, code).map((t) => textWidth(t, size)));
      if (widest + 10 > 18)
        scale = valueAxisScale(
          extent[0],
          extent[1],
          scaleOptions(spec, (length * 18) / (widest + 10), percent),
        );
    }
    return scale;
  };

  const build = (plot: Rect) => {
    const n = slots;
    const revCat = (f: number) => (catAxis.reversed ? 1 - f : f);
    const catFrac = (slot: number) => (between ? (slot + 0.5) / n : n > 1 ? slot / (n - 1) : 0.5);
    const edgeFrac = (k: number) => (between ? k / n : n > 1 ? k / (n - 1) : 0.5);
    const catPx = (f: number) =>
      horizontal ? plot.y + plot.height * (1 - f) : plot.x + plot.width * f;
    const valPx = (f: number) =>
      horizontal ? plot.x + plot.width * f : plot.y + plot.height * (1 - f);
    const valLen = horizontal ? plot.width : plot.height;
    const catLen = horizontal ? plot.height : plot.width;

    const valFont = paint.font(valAxis.font);
    const valCode = formatOn('value', valAxis);
    const primaryOn = xy || groups.some((g) => g.axis === 'value');
    const valueScale = fitScale(
      valAxis,
      extentOf(primaryOn ? 'value' : 'secondaryValue'),
      valLen,
      percentOn(primaryOn ? 'value' : 'secondaryValue'),
      valCode,
      horizontal,
      valFont.size,
    );
    const secFont = paint.font(secAxis.font);
    const secCode = formatOn('secondaryValue', secAxis);
    const secScale = secondary
      ? fitScale(
          secAxis,
          extentOf('secondaryValue'),
          valLen,
          percentOn('secondaryValue'),
          secCode,
          horizontal,
          secFont.size,
        )
      : undefined;
    const catFont = paint.font(catAxis.font);
    const xCode = catAxis.numberFormat ?? data.series[0]?.categoryFormat ?? 'General';
    const xScale = xy
      ? fitScale(catAxis, xExtent(), plot.width, false, xCode, true, catFont.size)
      : undefined;

    const scaleOf = (axis: ValueAxisId) =>
      axis === 'secondaryValue' ? (secScale ?? valueScale) : valueScale;
    const specOf = (axis: ValueAxisId) => (axis === 'secondaryValue' ? secAxis : valAxis);
    const valuePixel = (axis: ValueAxisId, value: number) => {
      const f = scaleFraction(scaleOf(axis), value);
      return valPx(specOf(axis).reversed ? 1 - f : f);
    };
    const xPixel = (x: number) =>
      plot.x + plot.width * revCat(xScale ? scaleFraction(xScale, x) : 0);
    const catPixel = xy ? xPixel : (slot: number) => catPx(revCat(catFrac(slot)));

    const renders: AxisRender[] = [];
    const lowHigh = (axis: ValueAxisId) => {
      const scale = scaleOf(axis);
      return [valuePixel(axis, scale.min), valuePixel(axis, scale.max)] as const;
    };

    // The category axis (a scatter chart's X axis).
    {
      const [low, high] = lowHigh('value');
      const line = valuePixel('value', crossingValue(valueScale, catAxis.crosses));
      let plan: LabelPlan;
      let positions: number[];
      let ticks: number[];
      let minor: number[] = [];
      if (xScale) {
        const texts = tickTexts(xScale, catAxis, xCode);
        const values = scaleTicks(xScale);
        positions = values.map(xPixel);
        ticks = positions;
        minor = minorTicks(xScale).map(xPixel);
        const widest = Math.max(0, ...texts.map((t) => textWidth(t, catFont.size)));
        plan = {
          labels: texts.map((text, index) => ({ index, lines: [text] })),
          rotate: 0,
          thickness: widest > 0 ? lineHeight(catFont.size) : 0,
        };
      } else {
        const spacing = catLen / (between ? n : Math.max(1, n - 1));
        plan = horizontal
          ? planVertical(categoryTexts, spacing, catFont.size, inner.width * 0.4)
          : planHorizontal(categoryTexts, spacing, catFont.size, inner.height * 0.5);
        positions = categoryTexts.map((_, slot) => catPixel(slot));
        ticks = Array.from({ length: between ? n + 1 : n }, (_, k) => catPx(revCat(edgeFrac(k))));
      }
      renders.push({
        id: 'category',
        axis: catAxis,
        vertical: horizontal,
        ticks,
        minor,
        labels: plan.labels.map((label) => ({
          pos: positions[label.index] ?? 0,
          lines: label.lines,
        })),
        rotate: plan.rotate,
        thickness: plan.thickness,
        anchor: labelAnchor(catAxis.labelPosition, low, high, line),
        line,
        font: catFont,
      });
    }

    // The value axes.
    const valueRender = (id: ValueAxisId, spec: ChartAxis, code: string, font: Font) => {
      const scale = scaleOf(id);
      const texts = tickTexts(scale, spec, code);
      const ticks = scaleTicks(scale).map((v) => valuePixel(id, v));
      const low = xy ? xPixel(xScale?.min ?? 0) : catPx(revCat(0));
      const high = xy ? xPixel(xScale?.max ?? 1) : catPx(revCat(1));
      let line: number;
      if (xy && xScale) line = xPixel(crossingValue(xScale, spec.crosses));
      else if (id === 'secondaryValue') line = spec.crosses === 'min' ? low : high;
      else if (spec.crosses === 'max') line = high;
      else if (typeof spec.crosses === 'number')
        line = catPx(revCat(edgeFrac(Math.max(0, Math.min(n, spec.crosses - 1)))));
      else line = low;
      const widest = Math.max(0, ...texts.map((t) => textWidth(t, font.size)));
      const anchor: { at: number; dir: 1 | -1 } | null =
        id === 'secondaryValue' && spec.labelPosition === 'nextTo'
          ? { at: line, dir: line === low ? (low >= high ? 1 : -1) : high >= low ? 1 : -1 }
          : labelAnchor(spec.labelPosition, low, high, line);
      renders.push({
        id,
        axis: spec,
        vertical: !horizontal,
        ticks,
        minor: minorTicks(scale).map((v) => valuePixel(id, v)),
        labels: texts.map((text, i) => ({ pos: ticks[i] ?? 0, lines: [text] })),
        rotate: 0,
        thickness: horizontal ? lineHeight(font.size) : widest,
        anchor,
        line,
        font,
      });
    };
    valueRender('value', valAxis, valCode, valFont);
    if (secondary) valueRender('secondaryValue', secAxis, secCode, secFont);

    // The room each side needs for labels and titles that sit outside the plot.
    const margins = { left: 0, right: 0, top: 0, bottom: 0 };
    for (const render of renders) {
      if (!render.axis.visible) continue;
      const title = titleText(render.axis.title);
      const anchor = render.anchor ?? {
        at: render.vertical ? plot.x : plot.y + plot.height,
        dir: render.vertical ? -1 : 1,
      };
      const edge = render.vertical
        ? anchor.dir < 0
          ? plot.x
          : plot.x + plot.width
        : anchor.dir < 0
          ? plot.y
          : plot.y + plot.height;
      const atEdge = render.anchor !== null && Math.abs(anchor.at - edge) <= 1;
      if (!atEdge && !title) continue;
      let need = atEdge ? render.thickness + GAP : 0;
      if (
        atEdge &&
        (render.axis.majorTickMark === 'outside' || render.axis.majorTickMark === 'cross')
      )
        need += TICK;
      if (title) need += lineHeight(paint.font(render.axis.title?.font, 10).size) + GAP;
      const side = render.vertical
        ? anchor.dir < 0
          ? 'left'
          : 'right'
        : anchor.dir < 0
          ? 'top'
          : 'bottom';
      margins[side] = Math.max(margins[side], need);
    }

    return {
      renders,
      margins,
      scales: { value: valueScale, secondaryValue: secScale, x: xScale },
      catPixel,
      valuePixel,
      slotSize: xy ? 0 : catLen / (between ? n : Math.max(1, n - 1)),
    };
  };

  // Measure, shrink the plot to fit the labels, and measure again.
  let plot = { ...inner };
  let built = build(plot);
  for (let pass = 0; pass < 3; pass++) {
    const { margins } = built;
    const next: Rect = {
      x: inner.x + margins.left,
      y: inner.y + margins.top + (margins.top ? 0 : 4),
      width: Math.max(10, inner.width - margins.left - margins.right - (margins.right ? 0 : 4)),
      height: Math.max(10, inner.height - margins.top - margins.bottom - (margins.top ? 0 : 4)),
    };
    const same =
      Math.abs(next.x - plot.x) < 0.5 &&
      Math.abs(next.y - plot.y) < 0.5 &&
      Math.abs(next.width - plot.width) < 0.5 &&
      Math.abs(next.height - plot.height) < 0.5;
    plot = next;
    built = build(plot);
    if (same) break;
  }

  const { renders, scales, catPixel, valuePixel, slotSize } = built;
  const back: Mark[] = [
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
  ];
  const front: Mark[] = [];
  for (const render of renders) axisMarks(chart, render, plot, paint, back, front);

  return {
    plot,
    horizontal,
    xy,
    groups,
    slots,
    between,
    dates,
    slotOf,
    slotSize,
    catPixel,
    valuePixel,
    at: (cat, value) => (horizontal ? { x: value, y: cat } : { x: cat, y: value }),
    base: (axis) => {
      const scale =
        axis === 'secondaryValue' ? (scales.secondaryValue ?? scales.value) : scales.value;
      return crossingValue(scale, catAxis.crosses);
    },
    scales,
    back,
    front,
  };
}

function lineStroke(
  paint: ChartPaint,
  line: ChartAxis['line'],
  fallback: string | null,
): { color: string | null; width: number } {
  if (line?.none) return { color: null, width: 0 };
  const color = line?.color ? paint.hex(line.color) : fallback;
  return { color, width: pt(line?.width ?? 0.75) };
}

/** The gridlines, line, ticks, labels and title of one axis. */
function axisMarks(
  chart: Chart,
  render: AxisRender,
  plot: Rect,
  paint: ChartPaint,
  back: Mark[],
  front: Mark[],
): void {
  const { axis, vertical, id } = render;
  const name = axisName(chart, id);
  // Gridlines run across the plot from each tick of this axis.
  const across = (pos: number) =>
    vertical
      ? `M${String(plot.x)},${String(crisp(pos))}H${String(plot.x + plot.width)}`
      : `M${String(crisp(pos))},${String(plot.y)}V${String(plot.y + plot.height)}`;
  const gridColor = axis.gridlines?.color ? paint.hex(axis.gridlines.color) : paint.gridline;
  const gridWidth = pt(axis.gridlines?.width ?? 0.75);
  if (axis.minorGridlines && render.minor.length)
    back.push({
      type: 'path',
      d: render.minor.map(across).join(''),
      fill: null,
      stroke: gridColor,
      strokeWidth: gridWidth,
      opacity: 0.5,
      part: { kind: 'gridlines', axis: id },
      tooltip: [`${name} Minor Gridlines`],
    });
  if (axis.majorGridlines)
    back.push({
      type: 'path',
      d: render.ticks.map(across).join(''),
      fill: null,
      stroke: gridColor,
      strokeWidth: gridWidth,
      part: { kind: 'gridlines', axis: id },
      tooltip: [`${name} Major Gridlines`],
    });
  if (!axis.visible) return;

  // Excel draws a category axis' line by default and leaves value axes bare.
  const isCategory = id === 'category' && !isXYType(chart.type);
  const stroke = lineStroke(paint, axis.line, isCategory ? paint.axisLine : null);
  const line = crisp(render.line);
  const start = vertical ? plot.y : plot.x;
  const end = vertical ? plot.y + plot.height : plot.x + plot.width;
  if (stroke.color) {
    front.push({
      type: 'path',
      d: vertical
        ? `M${String(line)},${String(start)}V${String(end)}`
        : `M${String(start)},${String(line)}H${String(end)}`,
      fill: null,
      stroke: stroke.color,
      strokeWidth: stroke.width,
      part: { kind: 'axis', axis: id },
      tooltip: [name],
    });
    const dir = render.anchor?.dir ?? (vertical ? -1 : 1);
    const tickPath = (positions: number[], mark: ChartAxis['majorTickMark'], length: number) => {
      if (mark === 'none' || !positions.length) return '';
      const from = mark === 'inside' ? 0 : mark === 'cross' ? -length : 0;
      const sign = mark === 'inside' ? -dir : dir;
      const span = mark === 'cross' ? length * 2 : length;
      return positions
        .map((p) =>
          vertical
            ? `M${String(line + sign * from)},${String(crisp(p))}h${String(sign * span)}`
            : `M${String(crisp(p))},${String(line + sign * from)}v${String(sign * span)}`,
        )
        .join('');
    };
    const d =
      tickPath(render.ticks, axis.majorTickMark, TICK) +
      tickPath(render.minor, axis.minorTickMark, TICK / 2);
    if (d)
      front.push({
        type: 'path',
        d,
        fill: null,
        stroke: stroke.color,
        strokeWidth: stroke.width,
        part: { kind: 'axis', axis: id },
      });
  }

  const { anchor, font } = render;
  let labelEdge = anchor?.at ?? (vertical ? plot.x : plot.y + plot.height);
  const dir = anchor?.dir ?? (vertical ? -1 : 1);
  if (anchor && render.labels.length) {
    const offset =
      GAP + (axis.majorTickMark === 'outside' || axis.majorTickMark === 'cross' ? TICK : 0);
    const at = anchor.at + dir * offset;
    // A hit area over the labels, so hovering anywhere on them names the axis.
    const lo = Math.min(...render.labels.map((l) => l.pos));
    const hi = Math.max(...render.labels.map((l) => l.pos));
    const pad = render.rotate ? 0 : vertical ? lineHeight(font.size) / 2 : 20;
    front.push({
      type: 'rect',
      ...(vertical
        ? {
            x: dir < 0 ? at - render.thickness : at,
            y: lo - pad,
            width: render.thickness,
            height: hi - lo + pad * 2,
          }
        : {
            x: lo - pad,
            y: dir < 0 ? at - render.thickness : at,
            width: hi - lo + pad * 2,
            height: render.thickness,
          }),
      fill: 'transparent',
      part: { kind: 'axis', axis: id },
      tooltip: [name],
    });
    for (const label of render.labels) {
      const base = {
        type: 'text' as const,
        lines: label.lines,
        size: font.size,
        color: font.color,
        bold: font.bold,
        italic: font.italic,
        part: { kind: 'axis' as const, axis: id },
        tooltip: [name],
      };
      if (vertical)
        front.push({
          ...base,
          x: at,
          y: label.pos,
          anchor: dir < 0 ? 'end' : 'start',
          baseline: 'middle',
        });
      else if (render.rotate)
        front.push({
          ...base,
          x: label.pos + 3,
          y: at + dir * 2,
          anchor: dir > 0 ? 'end' : 'start',
          baseline: 'middle',
          rotate: render.rotate,
        });
      else
        front.push({
          ...base,
          x: label.pos,
          y: at,
          anchor: 'middle',
          baseline: dir > 0 ? 'top' : 'bottom',
        });
    }
    labelEdge = at + dir * render.thickness;
  }

  const title = titleText(axis.title);
  if (title) {
    const titleFont = paint.font(axis.title?.font, 10);
    const pos = labelEdge + dir * GAP;
    front.push({
      type: 'text',
      lines: [title],
      x: vertical ? pos + (dir * lineHeight(titleFont.size)) / 2 : plot.x + plot.width / 2,
      y: vertical ? plot.y + plot.height / 2 : pos,
      size: titleFont.size,
      color: titleFont.color,
      bold: titleFont.bold,
      italic: titleFont.italic,
      anchor: 'middle',
      baseline: vertical ? 'middle' : dir > 0 ? 'top' : 'bottom',
      rotate: vertical ? -90 : undefined,
      part: { kind: 'axisTitle', axis: id },
      tooltip: [`${name} Title`],
    });
  }
}
