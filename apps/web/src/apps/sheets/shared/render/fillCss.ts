import type { Fill, FillPattern, Gradient } from '../model/styles';

import { cssColor } from './colors';

/**
 * Fills as CSS backgrounds: Excel's patterns as the 8 by 8 pixel tiles it
 * draws them with, and gradients as CSS gradients.
 */

type Bitmap = (x: number, y: number) => boolean;

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** Which pixels of the tile each pattern sets, in the pattern colour. */
const BITMAPS: Record<Exclude<FillPattern, 'solid'>, Bitmap> = {
  darkGray: (x, y) => !(mod(x + 2 * mod(y, 2), 4) === 0),
  mediumGray: (x, y) => mod(x + y, 2) === 0,
  lightGray: (x, y) => mod(x + 2 * mod(y, 2), 4) === 0,
  gray125: (x, y) => mod(y, 2) === 0 && mod(x + 2 * mod(y / 2, 2), 4) === 0,
  gray0625: (x, y) => mod(y, 4) === 0 && mod(x + 2 * mod(y / 4, 2), 4) === 0,
  darkHorizontal: (_x, y) => mod(y, 4) < 2,
  darkVertical: (x) => mod(x, 4) < 2,
  darkDown: (x, y) => mod(x - y, 4) < 2,
  darkUp: (x, y) => mod(x + y, 4) < 2,
  darkGrid: (x, y) => mod(x, 4) < 2 === mod(y, 4) < 2,
  darkTrellis: (x, y) => mod(x - y, 4) < 2 || mod(x + y, 4) < 2,
  lightHorizontal: (_x, y) => mod(y, 4) === 0,
  lightVertical: (x) => mod(x, 4) === 0,
  lightDown: (x, y) => mod(x - y, 4) === 0,
  lightUp: (x, y) => mod(x + y, 4) === 0,
  lightGrid: (x, y) => mod(x, 4) === 0 || mod(y, 4) === 0,
  lightTrellis: (x, y) => mod(x - y, 4) === 0 || mod(x + y, 4) === 0,
};

/** The share of a pattern's pixels drawn in the pattern colour. */
export function patternCoverage(pattern: FillPattern): number {
  if (pattern === 'solid') return 0;
  let set = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (BITMAPS[pattern](x, y)) set++;
  return set / 64;
}

/** A pattern's 8 by 8 tile as an SVG data URL, its pixels in `color`. */
export function patternTile(pattern: Exclude<FillPattern, 'solid'>, color: string): string {
  let path = '';
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) if (BITMAPS[pattern](x, y)) path += `M${x} ${y}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges"><path fill="${color}" d="${path}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** A gradient as a CSS `linear-gradient` or, for a path gradient, `radial-gradient`. */
export function gradientCss(gradient: Gradient): string {
  const stops = gradient.stops
    .map((stop) => `${cssColor(stop.color, '#ffffff') ?? '#ffffff'} ${stop.position * 100}%`)
    .join(', ');
  if (gradient.type === 'path') {
    const x = ((gradient.left + gradient.right) / 2) * 100;
    const y = ((gradient.top + gradient.bottom) / 2) * 100;
    return `radial-gradient(farthest-corner at ${x}% ${y}%, ${stops})`;
  }
  // Excel's 0 degrees runs left to right, CSS's bottom to top.
  return `linear-gradient(${gradient.degree + 90}deg, ${stops})`;
}

/**
 * A fill as a CSS `background`, or undefined for none. Pattern pixels grow
 * with the zoom past 100%, by `scale`.
 */
export function fillBackground(fill: Fill | null, scale = 1): string | undefined {
  if (!fill) return undefined;
  if (fill.gradient) return gradientCss(fill.gradient);
  const back = cssColor(fill.color, '#ffffff') ?? '#ffffff';
  if (fill.pattern === 'solid') return back;
  const front = cssColor(fill.patternColor, '#000000') ?? '#000000';
  const tile = 8 * Math.max(1, Math.round(scale));
  return `${patternTile(fill.pattern, front)} 0 0 / ${tile}px ${tile}px, ${back}`;
}
