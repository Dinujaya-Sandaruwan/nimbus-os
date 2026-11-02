import { lineHeight, textWidth } from './textMetrics';
import type { Mark, MarkerMark, Rect, TextMark } from './types';

/** Shapes ChartView draws marks with, and the boxes selections are drawn round. */

/** Excel draws chart text in the theme's body font. */
export const CHART_FONT = 'Calibri, Carlito, "Segoe UI", Arial, sans-serif';

/** Rounds to hundredths, to keep SVG paths short. */
export const r = (v: number) => Math.round(v * 100) / 100;

/** A marker symbol as a path about (x, y), `s` pixels across. */
export function markerPath(symbol: MarkerMark['symbol'], x: number, y: number, s: number): string {
  const h = s / 2;
  switch (symbol) {
    case 'square':
      return `M${r(x - h)},${r(y - h)}h${r(s)}v${r(s)}h${r(-s)}Z`;
    case 'diamond':
      return `M${r(x)},${r(y - h)}L${r(x + h)},${r(y)}L${r(x)},${r(y + h)}L${r(x - h)},${r(y)}Z`;
    case 'triangle':
      return `M${r(x)},${r(y - h)}L${r(x + h)},${r(y + h)}L${r(x - h)},${r(y + h)}Z`;
    case 'x':
      return `M${r(x - h)},${r(y - h)}L${r(x + h)},${r(y + h)}M${r(x + h)},${r(y - h)}L${r(x - h)},${r(y + h)}`;
    case 'plus':
      return `M${r(x - h)},${r(y)}h${r(s)}M${r(x)},${r(y - h)}v${r(s)}`;
    case 'star':
      // Excel's star is an asterisk: an x with an upright stroke through it.
      return `${markerPath('x', x, y, s)}M${r(x)},${r(y - h)}v${r(s)}`;
    case 'dash':
      return `M${r(x - h)},${r(y - s / 8)}h${r(s)}v${r(s / 4)}h${r(-s)}Z`;
    case 'dot':
      return `M${r(x - s / 4)},${r(y - s / 8)}h${r(h)}v${r(s / 4)}h${r(-h)}Z`;
    case 'circle':
      return `M${r(x - h)},${r(y)}a${r(h)},${r(h)} 0 1 0 ${r(s)},0a${r(h)},${r(h)} 0 1 0 ${r(-s)},0Z`;
  }
}

/** Symbols drawn as strokes only. */
export const OPEN = new Set(['x', 'plus', 'star']);

/** The top of a text block of `count` lines, from where its `y` is. */
export function blockTop(mark: TextMark): number {
  const height = mark.lines.length * lineHeight(mark.size);
  if (mark.baseline === 'top') return mark.y;
  return mark.baseline === 'middle' ? mark.y - height / 2 : mark.y - height;
}

/** A text block's box, before any rotation. */
export function textBox(mark: TextMark): Rect {
  const width = Math.max(0, ...mark.lines.map((l) => textWidth(l, mark.size, mark.bold)));
  const height = mark.lines.length * lineHeight(mark.size);
  const x =
    mark.anchor === 'start'
      ? mark.x
      : mark.anchor === 'middle'
        ? mark.x - width / 2
        : mark.x - width;
  return { x, y: blockTop(mark), width, height };
}

export function markBox(mark: Mark): Rect | null {
  switch (mark.type) {
    case 'rect':
      return mark;
    case 'marker':
      return {
        x: mark.x - mark.size / 2,
        y: mark.y - mark.size / 2,
        width: mark.size,
        height: mark.size,
      };
    case 'text':
      return mark.rotate ? null : textBox(mark);
    case 'path':
      return null;
  }
}
