import type { Color, Gradient } from '../../../shared/model/styles';

/** The six ways Fill Effects shades a gradient. */
export type Shading =
  'horizontal' | 'vertical' | 'diagonalUp' | 'diagonalDown' | 'fromCorner' | 'fromCenter';

/** The Shading styles radios, in Excel's order. */
export const SHADINGS: readonly [Shading, string][] = [
  ['horizontal', 'Horizontal'],
  ['vertical', 'Vertical'],
  ['diagonalUp', 'Diagonal up'],
  ['diagonalDown', 'Diagonal down'],
  ['fromCorner', 'From corner'],
  ['fromCenter', 'From center'],
];

/** Each linear shading's angle as `.xlsx` writes it, the first variant's. */
const DEGREES: Record<Exclude<Shading, 'fromCorner' | 'fromCenter'>, number> = {
  horizontal: 90,
  vertical: 0,
  diagonalUp: 45,
  diagonalDown: 135,
};

/** The corner each From corner variant spreads from: left, top. */
const CORNERS: readonly [number, number][] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

/** How many variants a shading offers: From center has two, the rest four. */
export const variantCount = (shading: Shading): number => (shading === 'fromCenter' ? 2 : 4);

/**
 * The gradient Fill Effects makes: linear shadings run one colour to the
 * other, the other way round, or out from the middle and back; From corner
 * and From center spread from a corner or the middle.
 */
export function gradientFor(one: Color, two: Color, shading: Shading, variant: number): Gradient {
  const base = { left: 0, right: 0, top: 0, bottom: 0, degree: 0 };
  const stops = (...colors: Color[]) =>
    colors.map((color, index) => ({ position: index / (colors.length - 1), color }));
  if (shading === 'fromCenter')
    return {
      ...base,
      type: 'path',
      left: 0.5,
      right: 0.5,
      top: 0.5,
      bottom: 0.5,
      stops: variant ? stops(two, one) : stops(one, two),
    };
  if (shading === 'fromCorner') {
    const [x, y] = CORNERS[variant] ?? [0, 0];
    return { ...base, type: 'path', left: x, right: x, top: y, bottom: y, stops: stops(one, two) };
  }
  const degree = DEGREES[shading];
  if (variant === 1)
    return { ...base, type: 'linear', degree: degree + 180, stops: stops(one, two) };
  if (variant === 2) return { ...base, type: 'linear', degree, stops: stops(one, two, one) };
  if (variant === 3) return { ...base, type: 'linear', degree, stops: stops(two, one, two) };
  return { ...base, type: 'linear', degree, stops: stops(one, two) };
}

/** The shading and variant a gradient was made with, so Fill Effects reopens on it. */
export function shadingOf(gradient: Gradient): [Shading, number] {
  if (gradient.type === 'path') {
    if (gradient.left === 0.5 && gradient.top === 0.5) return ['fromCenter', 0];
    const index = CORNERS.findIndex(([x, y]) => x === gradient.left && y === gradient.top);
    return ['fromCorner', Math.max(0, index)];
  }
  const degree = ((gradient.degree % 360) + 360) % 360;
  for (const [shading, at] of Object.entries(DEGREES) as [Shading, number][]) {
    if (degree === at + 180) return [shading, 1];
    if (degree === at) return [shading, gradient.stops.length === 3 ? 2 : 0];
  }
  return ['horizontal', 0];
}
