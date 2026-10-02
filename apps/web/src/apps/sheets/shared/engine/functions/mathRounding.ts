import { roundHalfAway, shiftDecimal } from './math';
import { DIV0, NUM, numberFunction, to15, unsignedZero } from './numberFunctions';
import { registerFunctions } from './registry';

/** Math & Trig: the many ways Excel rounds a number. */

/**
 * Rounds away from zero (`up`) or toward it at `digits` decimal places, on
 * the number as Excel shows it to 15 significant digits, so
 * ROUNDDOWN(0.1*3, 1) is 0.3 rather than 0.3's binary neighbour.
 */
export function roundDirected(x: number, digits: number, up: boolean): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  if (digits > 308) return x;
  if (digits < -308) return 0;
  const scaled = shiftDecimal(Math.abs(to15(x)), digits);
  const rounded = shiftDecimal(up ? Math.ceil(scaled) : Math.floor(scaled), -digits);
  return unsignedZero(x < 0 ? -rounded : rounded);
}

/** `x` rounded up (toward +infinity) or down to a multiple of `step`, step > 0 or < 0. */
function toMultiple(x: number, step: number, up: boolean): number {
  const q = to15(x / step);
  return unsignedZero(to15((up ? Math.ceil(q) : Math.floor(q)) * step));
}

/**
 * `x` rounded up or down to a multiple of |step|. `mirrored` rounds a
 * negative number as its positive counterpart, so up is away from zero.
 */
function toMultipleMath(x: number, step: number, up: boolean, mirrored: boolean): number {
  const s = Math.abs(step);
  if (s === 0 || x === 0) return 0;
  // Mirrored, negative numbers round as their positive counterparts would.
  if (mirrored && x < 0) return -toMultiple(-x, s, up);
  return toMultiple(x, s, up);
}

registerFunctions([
  numberFunction('ROUNDUP', 2, 2, ([n = 0, d = 0]) => roundDirected(n, Math.trunc(d), true)),
  numberFunction('ROUNDDOWN', 2, 2, ([n = 0, d = 0]) => roundDirected(n, Math.trunc(d), false)),
  numberFunction('TRUNC', 1, 2, ([n = 0, d = 0]) => roundDirected(n, Math.trunc(d), false), [
    undefined,
    0,
  ]),
  numberFunction('INT', 1, 1, ([n = 0]) => Math.floor(n)),
  numberFunction('MROUND', 2, 2, ([n = 0, m = 0]) => {
    if (m === 0 || n === 0) return 0;
    if (n > 0 !== m > 0) return NUM;
    return to15(roundHalfAway(n / m, 0) * m);
  }),
  numberFunction('CEILING', 2, 2, ([n = 0, s = 0]) => {
    if (s === 0 || n === 0) return 0;
    if (n > 0 && s < 0) return NUM;
    return toMultiple(n, s, true);
  }),
  numberFunction('FLOOR', 2, 2, ([n = 0, s = 0]) => {
    if (n === 0) return 0;
    if (s === 0) return DIV0;
    if (n > 0 && s < 0) return NUM;
    return toMultiple(n, s, false);
  }),
  numberFunction('CEILING.PRECISE', 1, 2, ([n = 0, s = 1]) => toMultipleMath(n, s, true, false), [
    undefined,
    1,
  ]),
  numberFunction('ISO.CEILING', 1, 2, ([n = 0, s = 1]) => toMultipleMath(n, s, true, false), [
    undefined,
    1,
  ]),
  numberFunction('FLOOR.PRECISE', 1, 2, ([n = 0, s = 1]) => toMultipleMath(n, s, false, false), [
    undefined,
    1,
  ]),
  numberFunction(
    'CEILING.MATH',
    1,
    3,
    ([n = 0, s = 1, mode = 0]) => toMultipleMath(n, s, true, mode !== 0),
    [undefined, 1, 0],
  ),
  numberFunction(
    'FLOOR.MATH',
    1,
    3,
    ([n = 0, s = 1, mode = 0]) => toMultipleMath(n, s, false, mode !== 0),
    [undefined, 1, 0],
  ),
  numberFunction('EVEN', 1, 1, ([n = 0]) => {
    const up = Math.ceil(to15(Math.abs(n) / 2)) * 2;
    return n < 0 ? -up : up;
  }),
  numberFunction('ODD', 1, 1, ([n = 0]) => {
    const up = Math.ceil(to15((Math.abs(n) + 1) / 2)) * 2 - 1;
    return n < 0 ? -up : up;
  }),
]);
