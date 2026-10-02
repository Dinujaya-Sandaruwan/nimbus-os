import type { BorderEdge, CellStyle, Fill, FillPattern } from '../model/styles';

import { cssColor, isDark } from './colors';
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

/** How much of the pattern colour each shaded pattern shows. */
const SHADES: Partial<Record<FillPattern, number>> = {
  darkGray: 0.75,
  mediumGray: 0.5,
  lightGray: 0.25,
  gray125: 0.125,
  gray0625: 0.0625,
};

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

/** A fill as a CSS colour (patterns shown as the shade they average to), or undefined for none. */
export function fillColor(fill: Fill | null): string | undefined {
  if (!fill) return undefined;
  const back = cssColor(fill.color, '#ffffff') ?? '#ffffff';
  if (fill.pattern === 'solid') return back;
  const front = cssColor(fill.patternColor, '#000000') ?? '#000000';
  return mix(back, front, SHADES[fill.pattern] ?? 0.33);
}

/** The colour Automatic text draws in on a fill. */
export function autoTextColor(fill: string | undefined): string {
  return fill && isDark(fill) ? '#ffffff' : '#000000';
}

export interface BorderLine {
  /** Thickness in pixels. */
  width: number;
  style: 'solid' | 'dashed' | 'dotted' | 'double';
  color: string;
}

/** A border edge as a CSS line, thickened with the zoom as Excel does past 100%. */
export function borderLine(edge: BorderEdge, scale: number): BorderLine {
  const color = cssColor(edge.color, '#000000') ?? '#000000';
  const grow = Math.max(1, Math.round(scale));
  switch (edge.style) {
    case 'medium':
    case 'mediumDashed':
    case 'mediumDashDot':
    case 'mediumDashDotDot':
    case 'slantDashDot':
      return { width: 2 * grow, style: edge.style === 'medium' ? 'solid' : 'dashed', color };
    case 'thick':
      return { width: 3 * grow, style: 'solid', color };
    case 'double':
      return { width: 3 * grow, style: 'double', color };
    case 'hair':
    case 'dotted':
      return { width: grow, style: 'dotted', color };
    case 'dashed':
    case 'dashDot':
    case 'dashDotDot':
      return { width: grow, style: 'dashed', color };
    default:
      return { width: grow, style: 'solid', color };
  }
}
