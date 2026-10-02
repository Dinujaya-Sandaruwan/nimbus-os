import { describe, expect, it } from 'vitest';

import { fractionDigits, integerDigits, roundDecimal, toDecimal, toNumber } from './decimal';
import { formatGeneral, overflowText } from './generalFormat';

describe('decimal rounding', () => {
  it.each([
    [1.005, 2, '1', '01'],
    [2.675, 2, '2', '68'],
    [1.45, 1, '1', '5'],
    [0.5, 0, '1', ''],
    [9.995, 2, '10', '00'],
    [9.9951, 2, '10', '00'],
    [999.5, 0, '1000', ''],
    [0.004, 2, '', '00'],
    [0.005, 2, '', '01'],
    [0.0006, 2, '', '00'],
    [0.1 + 0.2, 17, '', '30000000000000000'],
    [123456789012345680000, 0, '123456789012346000000', ''],
  ])('rounds %d to %d places as %s.%s', (value, places, int, frac) => {
    const rounded = roundDecimal(toDecimal(value), places);
    expect(integerDigits(rounded)).toBe(int);
    expect(fractionDigits(rounded, places)).toBe(frac);
  });

  it('keeps 15 significant digits', () => {
    expect(toDecimal(1 / 3)).toEqual({ digits: '333333333333333', point: 0 });
    expect(toDecimal(-1234.5)).toEqual({ digits: '12345', point: 4 });
    expect(toDecimal(0.00012)).toEqual({ digits: '12', point: -3 });
    expect(toNumber(toDecimal(0.1 + 0.2))).toBe(0.3);
  });
});

describe('General format', () => {
  it.each([
    [0, '0'],
    [1, '1'],
    [-1, '-1'],
    [1.5, '1.5'],
    [0.1 + 0.2, '0.3'],
    [1 / 3, '0.333333333'],
    [2 / 3, '0.666666667'],
    [10 / 3, '3.333333333'],
    [-10 / 3, '-3.333333333'],
    [100 / 3, '33.33333333'],
    [1234567.891234, '1234567.891'],
    [12345678901, '12345678901'],
    [-12345678901, '-12345678901'],
    [123456789012, '1.23457E+11'],
    [-123456789012, '-1.23457E+11'],
    [99999999999.5, '1E+11'],
    [1234567890.5, '1234567891'],
    [1e15, '1E+15'],
    [1.23456789e100, '1.2346E+100'],
    [1e-7, '1E-07'],
    [0.00001, '1E-05'],
    [0.00001234, '1.234E-05'],
    [0.0001, '0.0001'],
    [0.000123456789, '0.000123457'],
    [0.1234567890123, '0.123456789'],
    [44927, '44927'],
    [1e308, '1E+308'],
  ])('shows %d as %s', (value, text) => {
    expect(formatGeneral(value)).toBe(text);
  });

  it('narrows to the width it is given', () => {
    expect(formatGeneral(1 / 3, 5)).toBe('0.333');
    expect(formatGeneral(1234.5678, 6)).toBe('1234.6');
    expect(formatGeneral(1234.5678, 4)).toBe('1235');
    expect(formatGeneral(12345, 5)).toBe('12345');
    expect(formatGeneral(123456, 5)).toBe('1E+05');
    expect(formatGeneral(123456, 4)).toBeUndefined();
    expect(formatGeneral(-1.5, 3)).toBe('-2');
    expect(formatGeneral(0.0001234, 5)).toBe('1E-04');
    expect(formatGeneral(0, 0)).toBeUndefined();
  });

  it('widens to 15 digits in wide columns', () => {
    expect(formatGeneral(123456789012, 20)).toBe('123456789012');
    expect(formatGeneral(Math.PI, 20)).toBe('3.14159265358979');
    expect(formatGeneral(Number('1234567890123456789'), 25)).toBe('1234567890123460000');
  });

  it('fills overflowing cells with #', () => {
    expect(overflowText(5)).toBe('#####');
    expect(overflowText(0)).toBe('#');
  });
});
