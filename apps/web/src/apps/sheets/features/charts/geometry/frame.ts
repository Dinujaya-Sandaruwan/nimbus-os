import { isPieType, seriesType, type Chart } from '../../../shared/model/charts';
import type { ResolvedChart } from '../resolve';
import { trendlineName } from '../trendline';
import type { ChartPaint } from './paint';
import { lineHeight, pt, textWidth, wrapText } from './textMetrics';
import type { ChartPart, Mark, MarkerMark, Rect } from './types';

/**
 * The chart's frame: its background, title and legend, and the rectangle
 * left inside them for the plot area and its axes.
 */

/** Excel keeps about 5 pt clear inside the chart area's edge. */
export const MARGIN = 7;

export interface LegendEntry {
  label: string;
  /** A filled square for columns, bars, areas and slices; a line (with its marker) for lines. */
  key: 'box' | 'line';
  fill?: string | null;
  stroke?: string | null;
  strokeWidth?: number;
  dash?: string;
  marker?: Omit<MarkerMark, 'type' | 'x' | 'y' | 'part'> | null;
  part: ChartPart;
}

/** The title Excel shows when none was typed: the series' name for one series, else "Chart Title". */
export function chartTitleText(chart: Chart, data: ResolvedChart): string | null {
  if (!chart.title) return null;
  if (chart.title.text !== undefined) return chart.title.text;
  if (data.title !== undefined) return data.title;
  const only = data.series.length === 1 ? data.series[0] : undefined;
  return only ? only.name : 'Chart Title';
}

/** The legend's entries in the order it lists them. */
export function legendEntries(chart: Chart, data: ResolvedChart, paint: ChartPaint): LegendEntry[] {
  const pie = isPieType(chart.type);
  if (pie || (paint.varies && data.series.length === 1)) {
    const points = data.categories.length;
    return data.categories.map((label, point) => {
      const fill = paint.seriesFill(0, point, points);
      const outline = paint.seriesOutline(0, point, points);
      return {
        label,
        key: 'box',
        fill: fill.color,
        stroke: pie ? null : outline.color,
        part: { kind: 'legend', series: 0, point },
      };
    });
  }
  const entries: LegendEntry[] = [];
  chart.series.forEach((series, index) => {
    const resolved = data.series[index];
    if (!resolved) return;
    const type = seriesType(chart, series);
    const lineLike =
      type === 'line' ||
      (type === 'scatter' && (chart.scatterStyle ?? 'marker') !== 'marker') ||
      (type === 'radar' && chart.radarStyle !== 'filled');
    if (lineLike) {
      const line = paint.seriesLine(index);
      entries.push({
        label: resolved.name,
        key: 'line',
        stroke: line.color,
        strokeWidth: line.width,
        dash: line.dash,
        marker: paint.marker(index),
        part: { kind: 'legend', series: index },
      });
    } else if (type === 'scatter') {
      entries.push({
        label: resolved.name,
        key: 'line',
        stroke: null,
        marker: paint.marker(index),
        part: { kind: 'legend', series: index },
      });
    } else {
      const outline = paint.seriesOutline(index);
      entries.push({
        label: resolved.name,
        key: 'box',
        fill: paint.seriesFill(index).color,
        stroke: outline.color,
        part: { kind: 'legend', series: index },
      });
    }
    series.trendlines?.forEach((trend, t) => {
      const line = paint.seriesLine(index);
      entries.push({
        label: trendlineName(trend, resolved.name),
        key: 'line',
        stroke: trend.line?.color ? paint.hex(trend.line.color) : line.color,
        strokeWidth: pt(trend.line?.width ?? 1.5),
        dash: '1 3',
        part: { kind: 'legend', series: index, trendline: t },
      });
    });
  });
  return entries;
}

const KEY = 7;
const KEY_GAP = 4;
const ENTRY_GAP = 12;
const LINE_KEY = 20;

function entryWidth(entry: LegendEntry, size: number): number {
  return (entry.key === 'line' ? LINE_KEY : KEY) + KEY_GAP + textWidth(entry.label, size);
}

function legendMarks(
  entry: LegendEntry,
  x: number,
  y: number,
  size: number,
  color: string,
): Mark[] {
  const marks: Mark[] = [];
  const mid = y + lineHeight(size) / 2;
  const keyWidth = entry.key === 'line' ? LINE_KEY : KEY;
  if (entry.key === 'box') {
    marks.push({
      type: 'rect',
      x,
      y: mid - KEY / 2,
      width: KEY,
      height: KEY,
      fill: entry.fill ?? null,
      stroke: entry.stroke ?? null,
      strokeWidth: entry.stroke ? 0.75 : 0,
      part: entry.part,
      tooltip: ['Legend'],
    });
  } else {
    if (entry.stroke)
      marks.push({
        type: 'path',
        d: `M${String(x)},${String(mid)}h${String(LINE_KEY)}`,
        fill: null,
        stroke: entry.stroke,
        strokeWidth: entry.strokeWidth ?? 2,
        dash: entry.dash,
        part: entry.part,
        tooltip: ['Legend'],
      });
    if (entry.marker)
      marks.push({
        ...entry.marker,
        type: 'marker',
        x: x + LINE_KEY / 2,
        y: mid,
        part: entry.part,
        tooltip: ['Legend'],
      });
  }
  marks.push({
    type: 'text',
    lines: [entry.label],
    x: x + keyWidth + KEY_GAP,
    y: mid,
    size,
    color,
    anchor: 'start',
    baseline: 'middle',
    part: entry.part,
    tooltip: ['Legend'],
  });
  return marks;
}

interface LegendBlock {
  marks: Mark[];
  /** Where the legend sits, which the plot area keeps clear of unless it overlays. */
  box: Rect;
}

function layoutLegend(
  chart: Chart,
  entries: LegendEntry[],
  paint: ChartPaint,
  area: Rect,
): LegendBlock | null {
  const legend = chart.legend;
  if (!legend || entries.length === 0) return null;
  const font = paint.font(legend.font);
  const row = lineHeight(font.size);
  const vertical =
    legend.position === 'left' || legend.position === 'right' || legend.position === 'topRight';
  // Stacked columns and areas, and bars, list series top down as they're drawn: last first.
  const reverse =
    vertical &&
    !isPieType(chart.type) &&
    (chart.type === 'bar' ||
      ((chart.type === 'column' || chart.type === 'area') &&
        chart.grouping !== 'clustered' &&
        chart.grouping !== 'standard'));
  const ordered = reverse ? [...entries].reverse() : entries;
  const marks: Mark[] = [];
  let box: Rect;

  if (vertical) {
    const maxWidth = area.width * 0.4;
    const width = Math.min(maxWidth, Math.max(...ordered.map((e) => entryWidth(e, font.size))));
    const fits = Math.max(1, Math.floor((area.height - 8) / row));
    const shown = ordered.slice(0, fits);
    const height = shown.length * row;
    const x = legend.position === 'left' ? area.x : area.x + area.width - width;
    const y =
      legend.position === 'topRight' ? area.y : area.y + Math.max(0, (area.height - height) / 2);
    shown.forEach((entry, i) =>
      marks.push(...legendMarks(entry, x, y + i * row, font.size, font.color)),
    );
    box = { x, y, width, height };
  } else {
    // Entries flow in rows, each row centred.
    const rows: LegendEntry[][] = [[]];
    let used = 0;
    for (const entry of ordered) {
      const w = entryWidth(entry, font.size);
      const current = rows[rows.length - 1] ?? [];
      if (current.length && used + ENTRY_GAP + w > area.width) {
        rows.push([entry]);
        used = w;
      } else {
        current.push(entry);
        used += (current.length > 1 ? ENTRY_GAP : 0) + w;
      }
    }
    const kept = rows.slice(0, Math.max(1, Math.floor((area.height * 0.4) / row)));
    const height = kept.length * row;
    const y = legend.position === 'top' ? area.y : area.y + area.height - height;
    let widest = 0;
    kept.forEach((entriesInRow, r) => {
      const rowWidth =
        entriesInRow.reduce((sum, e) => sum + entryWidth(e, font.size), 0) +
        ENTRY_GAP * (entriesInRow.length - 1);
      widest = Math.max(widest, rowWidth);
      let x = area.x + (area.width - rowWidth) / 2;
      for (const entry of entriesInRow) {
        marks.push(...legendMarks(entry, x, y + r * row, font.size, font.color));
        x += entryWidth(entry, font.size) + ENTRY_GAP;
      }
    });
    box = { x: area.x + (area.width - widest) / 2, y, width: widest, height };
  }
  const format = legend.format;
  const fill = format?.fill?.type === 'solid' ? paint.hex(format.fill.color) : null;
  const stroke = format?.line?.color && !format.line.none ? paint.hex(format.line.color) : null;
  // A hit area under the entries, so the whole legend selects and shows its tip.
  marks.unshift({
    type: 'rect',
    x: box.x - 3,
    y: box.y - 2,
    width: box.width + 6,
    height: box.height + 4,
    fill: fill ?? 'transparent',
    stroke,
    strokeWidth: stroke ? 0.75 : 0,
    part: { kind: 'legend' },
    tooltip: ['Legend'],
  });
  return { marks, box };
}

export interface Frame {
  marks: Mark[];
  /** The space left for the plot area and its axes. */
  inner: Rect;
  legend: Rect | null;
}

/** Lays out the chart area, title and legend of a `width` × `height` chart. */
export function layoutFrame(
  chart: Chart,
  data: ResolvedChart,
  paint: ChartPaint,
  width: number,
  height: number,
): Frame {
  const marks: Mark[] = [
    {
      type: 'rect',
      x: 0.5,
      y: 0.5,
      width: width - 1,
      height: height - 1,
      fill: paint.background.color,
      opacity: paint.background.opacity,
      stroke: paint.border.color,
      strokeWidth: paint.border.width,
      radius: chart.roundedCorners ? 8 : 0,
      part: { kind: 'chartArea' },
      tooltip: ['Chart Area'],
    },
  ];
  let inner: Rect = {
    x: MARGIN,
    y: MARGIN,
    width: width - 2 * MARGIN,
    height: height - 2 * MARGIN,
  };

  const title = chartTitleText(chart, data);
  if (title !== null && title !== '') {
    const font = paint.font(chart.title?.font, 14);
    const lines = wrapText(title, font.size, inner.width * 0.8, 3);
    marks.push({
      type: 'text',
      lines,
      x: width / 2,
      y: inner.y + 3,
      size: font.size,
      color: font.color,
      bold: font.bold,
      italic: font.italic,
      anchor: 'middle',
      baseline: 'top',
      part: { kind: 'title' },
      tooltip: ['Chart Title'],
    });
    if (!chart.title?.overlay) {
      const used = lines.length * lineHeight(font.size) + 3 + 4;
      inner = { ...inner, y: inner.y + used, height: inner.height - used };
    }
  }

  const legend = layoutLegend(chart, legendEntries(chart, data, paint), paint, inner);
  if (legend) {
    marks.push(...legend.marks);
    if (!chart.legend?.overlay) {
      const gap = 6;
      const { box } = legend;
      switch (chart.legend?.position) {
        case 'bottom':
          inner = { ...inner, height: box.y - inner.y - gap };
          break;
        case 'top':
          inner = {
            ...inner,
            y: box.y + box.height + gap,
            height: inner.y + inner.height - (box.y + box.height + gap),
          };
          break;
        case 'left':
          inner = {
            ...inner,
            x: box.x + box.width + gap,
            width: inner.x + inner.width - (box.x + box.width + gap),
          };
          break;
        default:
          inner = { ...inner, width: box.x - inner.x - gap };
      }
    }
  }
  inner.width = Math.max(10, inner.width);
  inner.height = Math.max(10, inner.height);
  return { marks, inner, legend: legend?.box ?? null };
}
