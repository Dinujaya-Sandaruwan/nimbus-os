import type { ColorTheme } from '@/components/office/color';

import {
  isPieType,
  type Chart,
  type ChartFill,
  type ChartFont,
  type ChartLine,
  type ChartMarker,
  type LineDash,
  type ShapeFormat,
} from '../../../shared/model/charts';
import { chartStyle, type ChartStyleSpec } from '../chartStyles';
import { chartHex, seriesColor } from '../palette';
import { pt } from './textMetrics';
import type { MarkerMark } from './types';

/**
 * A chart's colours, lines and fonts resolved to pixels and hex: its
 * style's defaults, the palette's automatic series colours, and whatever
 * the Format pane set by hand on top.
 */
export interface Stroke {
  color: string | null;
  width: number;
  dash?: string;
  opacity?: number;
}

export interface Fill {
  color: string | null;
  opacity?: number;
}

export interface Font {
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
}

export interface ChartPaint {
  style: ChartStyleSpec;
  hex: (color: string) => string;
  background: Fill;
  border: Stroke;
  plotFill: Fill;
  plotBorder: Stroke;
  gridline: string;
  axisLine: string;
  /** Text not otherwise set: 9 pt in the style's text colour. */
  font: (override?: ChartFont, basePoints?: number, color?: string) => Font;
  labelColor: string;
  /** Whether points of a one-series chart (or a pie) get colours of their own. */
  varies: boolean;
  /** A series' (or, when colours vary, a point's) automatic colour. */
  autoColor: (series: number, point?: number, points?: number) => string;
  seriesFill: (series: number, point?: number, points?: number) => Fill;
  seriesOutline: (series: number, point?: number, points?: number) => Stroke;
  seriesLine: (series: number) => Stroke;
  marker: (
    series: number,
    point?: number,
    points?: number,
  ) => Omit<MarkerMark, 'type' | 'x' | 'y' | 'part'> | null;
}

export function dashArray(dash: LineDash | undefined, width: number): string | undefined {
  const w = Math.max(1, width);
  switch (dash) {
    case 'roundDot':
      return `${String(w * 0.01)} ${String(w * 2)}`;
    case 'squareDot':
      return `${String(w)} ${String(w)}`;
    case 'dash':
      return `${String(w * 4)} ${String(w * 3)}`;
    case 'dashDot':
      return `${String(w * 4)} ${String(w * 3)} ${String(w)} ${String(w * 3)}`;
    case 'longDash':
      return `${String(w * 8)} ${String(w * 3)}`;
    default:
      return undefined;
  }
}

const alpha = (transparency: number | undefined) =>
  transparency === undefined ? undefined : Math.max(0, Math.min(1, 1 - transparency));

export function chartPaint(chart: Chart, theme: ColorTheme): ChartPaint {
  const style = chartStyle(chart.style);
  const hex = (color: string) => chartHex(color, theme);
  const count = chart.series.length;
  // Varied colours only show on a pie or doughnut, or a chart of one series.
  const varies =
    (chart.varyColors ?? isPieType(chart.type)) && (isPieType(chart.type) || count === 1);

  const fillOf = (fill: ChartFill | undefined, auto: Fill): Fill => {
    if (!fill) return auto;
    if (fill.type === 'none') return { color: null };
    return { color: hex(fill.color), opacity: alpha(fill.transparency) };
  };
  const strokeOf = (line: ChartLine | undefined, auto: Stroke): Stroke => {
    if (!line) return auto;
    if (line.none) return { color: null, width: 0 };
    const width = line.width === undefined ? auto.width : pt(line.width);
    return {
      color: line.color ? hex(line.color) : auto.color,
      width,
      dash: line.dash ? dashArray(line.dash, width) : auto.dash,
      opacity: alpha(line.transparency) ?? auto.opacity,
    };
  };
  const format = (series: number, point?: number): ShapeFormat | undefined => {
    const s = chart.series[series];
    const own = point === undefined ? undefined : s?.points?.find((p) => p.index === point);
    if (!own) return s?.format;
    return { ...s?.format, ...own.format };
  };

  const autoColor = (series: number, point?: number, points = 1) =>
    varies && point !== undefined
      ? seriesColor(chart.colors, point, points)
      : seriesColor(chart.colors, series, count);

  const seriesFill = (series: number, point?: number, points?: number): Fill => {
    const auto: Fill = {
      color: hex(autoColor(series, point, points)),
      opacity: style.transparency === undefined ? undefined : 1 - style.transparency,
    };
    return fillOf(format(series, point)?.fill, auto);
  };

  const seriesOutline = (series: number, point?: number, points?: number): Stroke => {
    const pie = isPieType(chart.type);
    const outline = style.outline ?? (pie ? 'background1' : undefined);
    const auto: Stroke = outline
      ? {
          color: hex(outline === 'series' ? autoColor(series, point, points) : outline),
          width: pt(style.outlineWidth ?? 1),
        }
      : { color: null, width: 0 };
    return strokeOf(format(series, point)?.line, auto);
  };

  const seriesLine = (series: number): Stroke =>
    strokeOf(format(series)?.line, {
      color: hex(autoColor(series)),
      width: pt(style.lineWidth),
    });

  const marker = (series: number, point?: number, points?: number) => {
    const s = chart.series[series];
    const own: ChartMarker | undefined = s?.marker;
    const type = s?.type ?? chart.type;
    const scatterMarkers =
      type === 'scatter' && (chart.scatterStyle ?? 'marker').toLowerCase().includes('marker');
    const autoOn =
      (type === 'line' && (chart.markers ?? false)) ||
      scatterMarkers ||
      (type === 'radar' && chart.radarStyle === 'marker') ||
      (type === 'line' && style.markers);
    const symbol = own?.symbol ?? 'auto';
    if (symbol === 'none' || (symbol === 'auto' && !autoOn)) return null;
    const color = hex(autoColor(series, point, points));
    const size = pt(own?.size ?? 5);
    const fill = fillOf(own?.fill, { color });
    const stroke = strokeOf(own?.line, { color, width: pt(0.75) });
    return {
      symbol: symbol === 'auto' ? ('circle' as const) : symbol,
      size,
      fill: fill.color,
      stroke: stroke.color,
      strokeWidth: stroke.width,
      opacity: fill.opacity,
    };
  };

  const font = (override?: ChartFont, basePoints = 9, color = style.text): Font => {
    const base = chart.font;
    return {
      size: pt(override?.size ?? base?.size ?? basePoints),
      color: hex(override?.color ?? base?.color ?? color),
      bold: override?.bold ?? base?.bold ?? false,
      italic: override?.italic ?? base?.italic ?? false,
    };
  };

  return {
    style,
    hex,
    background: fillOf(chart.chartArea?.fill, { color: hex(style.background) }),
    border: strokeOf(chart.chartArea?.line, { color: hex(style.gridline), width: pt(0.75) }),
    plotFill: fillOf(chart.plotArea?.fill, {
      color: style.plotArea ? hex(style.plotArea) : null,
    }),
    plotBorder: strokeOf(chart.plotArea?.line, { color: null, width: 0 }),
    gridline: hex(style.gridline),
    axisLine: hex(style.axisLine),
    font,
    labelColor: hex(style.labelText),
    varies,
    autoColor,
    seriesFill,
    seriesOutline,
    seriesLine,
    marker,
  };
}
