import type { InfoEntry, InfoTable } from './infoTypes';

const INUMBER = 'is a complex number for which you want the result.';
const PLACES = 'is the number of characters to use.';
const BESSEL_X = 'is the value at which to evaluate the function.';
const BESSEL_N = 'is the order of the Bessel function.';
const SHIFT = 'is the number of bits to shift.';
const BIT = 'is the decimal representation of the binary number you want to evaluate.';

/** Converts between bases: `from` names the argument, `to` what it becomes. */
function convert(from: string, to: string, places: boolean): InfoEntry {
  const description = `Converts a ${from} number to ${to}.`;
  const number = `is the ${from} number you want to convert.`;
  return places
    ? ['number, [places]', description, number, PLACES]
    : ['number', description, number];
}

/** A function of one complex number. */
const complex = (description: string): InfoEntry => ['inumber', description, INUMBER];

/** Engineering functions: Bessel functions, bases, bits, complex numbers and units. */
export const ENGINEERING_INFO: InfoTable = {
  BESSELI: ['x, n', 'Returns the modified Bessel function In(x).', BESSEL_X, BESSEL_N],
  BESSELJ: ['x, n', 'Returns the Bessel function Jn(x).', BESSEL_X, BESSEL_N],
  BESSELK: ['x, n', 'Returns the modified Bessel function Kn(x).', BESSEL_X, BESSEL_N],
  BESSELY: ['x, n', 'Returns the Bessel function Yn(x).', BESSEL_X, BESSEL_N],
  BIN2DEC: convert('binary', 'decimal', false),
  BIN2HEX: convert('binary', 'hexadecimal', true),
  BIN2OCT: convert('binary', 'octal', true),
  BITAND: ['number1, number2', "Returns a bitwise 'And' of two numbers.", BIT],
  BITLSHIFT: [
    'number, shift_amount',
    'Returns a number shifted left by shift_amount bits.',
    BIT,
    SHIFT,
  ],
  BITOR: ['number1, number2', "Returns a bitwise 'Or' of two numbers.", BIT],
  BITRSHIFT: [
    'number, shift_amount',
    'Returns a number shifted right by shift_amount bits.',
    BIT,
    SHIFT,
  ],
  BITXOR: ['number1, number2', "Returns a bitwise 'Exclusive Or' of two numbers.", BIT],
  COMPLEX: [
    'real_num, i_num, [suffix]',
    'Converts real and imaginary coefficients into a complex number.',
    'is the real coefficient of the complex number.',
    'is the imaginary coefficient of the complex number.',
    'is the suffix for the imaginary component of the complex number.',
  ],
  CONVERT: [
    'number, from_unit, to_unit',
    'Converts a number from one measurement system to another.',
    'is the value in from_units to convert.',
    'is the units for number.',
    'is the units for the result.',
  ],
  DEC2BIN: convert('decimal', 'binary', true),
  DEC2HEX: convert('decimal', 'hexadecimal', true),
  DEC2OCT: convert('decimal', 'octal', true),
  DELTA: [
    'number1, [number2]',
    'Tests whether two numbers are equal.',
    'is the first number.',
    'is the second number.',
  ],
  ERF: [
    'lower_limit, [upper_limit]',
    'Returns the error function.',
    'is the lower bound for integrating ERF.',
    'is the upper bound for integrating ERF.',
  ],
  'ERF.PRECISE': [
    'x',
    'Returns the error function.',
    'is the lower bound for integrating ERF.PRECISE.',
  ],
  ERFC: [
    'x',
    'Returns the complementary error function.',
    'is the lower bound for integrating ERF.',
  ],
  'ERFC.PRECISE': [
    'x',
    'Returns the complementary error function.',
    'is the lower bound for integrating ERFC.PRECISE.',
  ],
  GESTEP: [
    'number, [step]',
    'Tests whether a number is greater than a threshold value.',
    'is the value to test against step.',
    'is the threshold value.',
  ],
  HEX2BIN: convert('hexadecimal', 'binary', true),
  HEX2DEC: convert('hexadecimal', 'decimal', false),
  HEX2OCT: convert('hexadecimal', 'octal', true),
  IMABS: complex('Returns the absolute value (modulus) of a complex number.'),
  IMAGINARY: complex('Returns the imaginary coefficient of a complex number.'),
  IMARGUMENT: complex('Returns the argument q, an angle expressed in radians.'),
  IMCONJUGATE: complex('Returns the complex conjugate of a complex number.'),
  IMCOS: complex('Returns the cosine of a complex number.'),
  IMCOSH: complex('Returns the hyperbolic cosine of a complex number.'),
  IMCOT: complex('Returns the cotangent of a complex number.'),
  IMCSC: complex('Returns the cosecant of a complex number.'),
  IMCSCH: complex('Returns the hyperbolic cosecant of a complex number.'),
  IMDIV: [
    'inumber1, inumber2',
    'Returns the quotient of two complex numbers.',
    'is the complex numerator or dividend.',
    'is the complex denominator or divisor.',
  ],
  IMEXP: complex('Returns the exponential of a complex number.'),
  IMLN: complex('Returns the natural logarithm of a complex number.'),
  IMLOG10: complex('Returns the base-10 logarithm of a complex number.'),
  IMLOG2: complex('Returns the base-2 logarithm of a complex number.'),
  IMPOWER: [
    'inumber, number',
    'Returns a complex number raised to an integer power.',
    'is a complex number you want to raise to a power.',
    'is the power to which you want to raise the complex number.',
  ],
  IMPRODUCT: [
    'inumber1, [inumber2], ...',
    'Returns the product of 1 to 255 complex numbers.',
    'Inumber1, Inumber2,... are from 1 to 255 complex numbers to multiply.',
  ],
  IMREAL: complex('Returns the real coefficient of a complex number.'),
  IMSEC: complex('Returns the secant of a complex number.'),
  IMSECH: complex('Returns the hyperbolic secant of a complex number.'),
  IMSIN: complex('Returns the sine of a complex number.'),
  IMSINH: complex('Returns the hyperbolic sine of a complex number.'),
  IMSQRT: complex('Returns the square root of a complex number.'),
  IMSUB: [
    'inumber1, inumber2',
    'Returns the difference of two complex numbers.',
    'is the complex number from which to subtract inumber2.',
    'is the complex number to subtract from inumber1.',
  ],
  IMSUM: [
    'inumber1, [inumber2], ...',
    'Returns the sum of complex numbers.',
    'are from 1 to 255 complex numbers to add.',
  ],
  IMTAN: complex('Returns the tangent of a complex number.'),
  OCT2BIN: convert('octal', 'binary', true),
  OCT2DEC: convert('octal', 'decimal', false),
  OCT2HEX: convert('octal', 'hexadecimal', true),
};
