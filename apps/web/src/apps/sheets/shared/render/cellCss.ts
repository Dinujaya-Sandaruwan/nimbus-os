import type { CSSProperties } from 'react';

import type { BorderEdge, BorderStyle, CellStyle, Fill } from '../model/styles';

import { cssColor, isDark } from './colors';
import { patternCoverage } from './fillCss';
import { fontFamily } from './fonts';

/**
 * How a cell style draws, as CSS. Sizes are in CSS pixels at `scale`, the
 * sheet's zoom as a fraction.
 */

/** Excel's gridline colour. */
export const GRIDLINE = '#d4d4d4';

/** A font size in points as CSS pixels. */
export const fontPx = (points: number, scale: number): number => (points * 4 * scale) / 3;

/** The CSS `font` shorthand a style's text draws in. */
export function cssFont(
  style: Pick<CellStyle, 'fontName' | 'fontSize' | 'bold' | 'italic'>,
  scale: number,
): string {
  const size = Math.round(fontPx(style.fontSize, scale) * 100) / 100;
  return `${style.italic ? 'italic ' : ''}${style.bold ? 700 : 400} ${size}px ${fontFamily(style.fontName)}`;
}

/** Underline and strikethrough as `text-decoration`, or undefined for none. */
export function textDecoration(style: Pick<CellStyle, 'underline' | 'strike'>): string | undefined {
  const lines = [];
  if (style.underline !== 'none') lines.push('underline');
  if (style.strike) lines.push('line-through');
  if (!lines.length) return undefined;
  return style.underline === 'double' || style.underline === 'doubleAccounting'
    ? `${lines.join(' ')} double`
    : lines.join(' ');
}

function mix(a: string, b: string, amount: number): string {
  const parse = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [x, y] = [parse(a), parse(b)];
  return `#${x
    .map((c, i) =>
      Math.round(c + ((y[i] ?? c) - c) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * A fill as one CSS colour, or undefined for none: patterns as the shade
 * they average to and gradients as their first colour, for text drawn on
 * them. `fillBackground` draws the fill itself.
 */
export function fillColor(fill: Fill | null): string | undefined {
  if (!fill) return undefined;
  const back = cssColor(fill.color, '#ffffff') ?? '#ffffff';
  if (fill.pattern === 'solid' || fill.gradient) return back;
  const front = cssColor(fill.patternColor, '#000000') ?? '#000000';
  return mix(back, front, patternCoverage(fill.pattern));
}

/** The colour Automatic text draws in on a fill. */
export function autoTextColor(fill: string | undefined): string {
  return fill && isDark(fill) ? '#ffffff' : '#000000';
}

export interface BorderLine {
  /** Thickness in pixels; a double line is two 1-pixel lines with a gap. */
  width: number;
  style: 'solid' | 'double';
  /** On and off runs in pixels, as SVG's `stroke-dasharray`; null for unbroken. */
  dash: number[] | null;
  color: string;
}

/** Each line style's thickness at 100% and its dashes, as Excel draws them on screen. */
const LINES: Record<BorderStyle, [width: number, dash: number[] | null]> = {
  thin: [1, null],
  hair: [1, [1, 1]],
  dotted: [1, [2, 2]],
  dashed: [1, [3, 1]],
  dashDot: [1, [9, 3, 3, 3]],
  dashDotDot: [1, [9, 3, 3, 3, 3, 3]],
  medium: [2, null],
  mediumDashed: [2, [9, 3]],
  mediumDashDot: [2, [9, 3, 3, 3]],
  mediumDashDotDot: [2, [9, 3, 3, 3, 3, 3]],
  slantDashDot: [2, [11, 1, 5, 1]],
  thick: [3, null],
  double: [3, null],
};

/** A border edge as a line, thickened with the zoom as Excel does past 100%. */
export function borderLine(edge: BorderEdge, scale: number): BorderLine {
  const color = cssColor(edge.color, '#000000') ?? '#000000';
  const grow = Math.max(1, Math.round(scale));
  const [width, dash] = LINES[edge.style];
  return {
    width: width * grow,
    style: edge.style === 'double' ? 'double' : 'solid',
    dash: dash?.map((run) => run * grow) ?? null,
    color,
  };
}

/**
 * A horizontal or vertical line's CSS: a border for unbroken lines, and a
 * repeating gradient for dashes, which CSS's own dashed and dotted can't match.
 */
export function lineCss(line: BorderLine, horizontal: boolean): CSSProperties {
  const side = horizontal ? 'borderTop' : 'borderLeft';
  if (!line.dash) return { [side]: `${line.width}px ${line.style} ${line.color}` };
  let at = 0;
  const runs = line.dash.map((run, index) => {
    const stop = `${index % 2 ? 'transparent' : line.color} ${at}px ${at + run}px`;
    at += run;
    return stop;
  });
  return {
    background: `repeating-linear-gradient(${horizontal ? 'to right' : 'to bottom'}, ${runs.join(', ')})`,
    [horizontal ? 'height' : 'width']: line.width,
  };
}
