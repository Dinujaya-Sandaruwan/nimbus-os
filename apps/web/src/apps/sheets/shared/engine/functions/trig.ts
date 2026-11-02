import { DIV0, NUM, numberFunction } from './numberFunctions';
import { registerFunctions } from './registry';

/** Math & Trig: trigonometric and hyperbolic functions, angles in radians. */

/** Excel won't take the sine, cosine or tangent of an angle of 2^27 or more. */
const MAX_ANGLE = 2 ** 27;

/** A circular function of an angle, #NUM! past MAX_ANGLE. */
function circular(fn: (x: number) => number) {
  return ([x = 0]: number[]) => (Math.abs(x) >= MAX_ANGLE ? NUM : fn(x));
}

/** A reciprocal function, #DIV/0! where the denominator is 0. */
function reciprocal(fn: (x: number) => number, limit = Infinity) {
  return ([x = 0]: number[]) => {
    if (Math.abs(x) >= limit) return NUM;
    const d = fn(x);
    return d === 0 ? DIV0 : 1 / d;
  };
}

registerFunctions([
  numberFunction('PI', 0, 0, () => Math.PI),
  numberFunction('SIN', 1, 1, circular(Math.sin)),
  numberFunction('COS', 1, 1, circular(Math.cos)),
  numberFunction('TAN', 1, 1, circular(Math.tan)),
  numberFunction('ASIN', 1, 1, ([x = 0]) => (Math.abs(x) > 1 ? NUM : Math.asin(x))),
  numberFunction('ACOS', 1, 1, ([x = 0]) => (Math.abs(x) > 1 ? NUM : Math.acos(x))),
  numberFunction('ATAN', 1, 1, ([x = 0]) => Math.atan(x)),
  numberFunction('ATAN2', 2, 2, ([x = 0, y = 0]) => (x === 0 && y === 0 ? DIV0 : Math.atan2(y, x))),
  numberFunction('SINH', 1, 1, ([x = 0]) => Math.sinh(x)),
  numberFunction('COSH', 1, 1, ([x = 0]) => Math.cosh(x)),
  numberFunction('TANH', 1, 1, ([x = 0]) => Math.tanh(x)),
  numberFunction('ASINH', 1, 1, ([x = 0]) => Math.asinh(x)),
  numberFunction('ACOSH', 1, 1, ([x = 0]) => (x < 1 ? NUM : Math.acosh(x))),
  numberFunction('ATANH', 1, 1, ([x = 0]) => (Math.abs(x) >= 1 ? NUM : Math.atanh(x))),
  numberFunction('COT', 1, 1, reciprocal(Math.tan, MAX_ANGLE)),
  numberFunction('CSC', 1, 1, reciprocal(Math.sin, MAX_ANGLE)),
  numberFunction('SEC', 1, 1, reciprocal(Math.cos, MAX_ANGLE)),
  numberFunction('COTH', 1, 1, reciprocal(Math.tanh, MAX_ANGLE)),
  numberFunction('CSCH', 1, 1, reciprocal(Math.sinh, MAX_ANGLE)),
  numberFunction('SECH', 1, 1, reciprocal(Math.cosh, MAX_ANGLE)),
  numberFunction('ACOT', 1, 1, ([x = 0]) => Math.PI / 2 - Math.atan(x)),
  numberFunction('ACOTH', 1, 1, ([x = 0]) => (Math.abs(x) <= 1 ? NUM : Math.atanh(1 / x))),
  numberFunction('DEGREES', 1, 1, ([x = 0]) => (x * 180) / Math.PI),
  numberFunction('RADIANS', 1, 1, ([x = 0]) => (x * Math.PI) / 180),
]);
