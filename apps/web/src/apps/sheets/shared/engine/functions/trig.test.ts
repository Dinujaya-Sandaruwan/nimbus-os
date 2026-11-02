import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('trigonometry', () => {
  it('gives circular functions and their inverses', () => {
    const { calc, near } = mathSheet();
    near('=PI()', 3.14159265358979, 1e-14);
    near('=SIN(PI()/2)', 1);
    near('=SIN(30*PI()/180)', 0.5);
    near('=COS(1.047)', 0.5001710745970701);
    near('=COS(60*PI()/180)', 0.5);
    near('=TAN(0.785)', 0.99920399010459);
    near('=ASIN(-0.5)', -0.523598776, 1e-9);
    near('=ACOS(-0.5)', 2.094395102, 1e-9);
    near('=ATAN(1)', 0.785398163, 1e-9);
    near('=ATAN2(1,1)', 0.785398163, 1e-9);
    near('=ATAN2(-1,-1)', -2.35619449, 1e-9);
    expect(calc('=ATAN2(0,0)')).toBe(err('#DIV/0!'));
    expect(calc('=ASIN(2)')).toBe(err('#NUM!'));
    expect(calc('=SIN(2^27)')).toBe(err('#NUM!'));
    near('=SIN(2^27-1)', Math.sin(2 ** 27 - 1));
  });

  it('gives hyperbolic functions and their inverses', () => {
    const { calc, near } = mathSheet();
    near('=SINH(1)', 1.175201194, 1e-9);
    near('=COSH(4)', 27.30823284, 1e-9);
    near('=TANH(-2)', -0.96402758, 1e-8);
    near('=ASINH(-2.5)', -1.647231146, 1e-9);
    expect(calc('=ACOSH(1)')).toBe(0);
    near('=ACOSH(10)', 2.993222846, 1e-9);
    near('=ATANH(0.76159416)', 1.00000001, 1e-8);
    expect(calc('=ACOSH(0.5)')).toBe(err('#NUM!'));
    expect(calc('=ATANH(1)')).toBe(err('#NUM!'));
    expect(calc('=SINH(1000)')).toBe(err('#NUM!'));
  });

  it('gives reciprocal functions', () => {
    const { calc, near } = mathSheet();
    near('=COT(30)', -0.156119952, 1e-8);
    near('=COTH(2)', 1.037314721, 1e-9);
    near('=CSC(15)', 1.537780562, 1e-9);
    near('=CSCH(1.5)', 0.469642441, 1e-8);
    near('=SEC(45)', 1.903594407, 1e-9);
    near('=SECH(45)', 5.72504e-20, 1e-5);
    near('=ACOT(2)', 0.463647609, 1e-9);
    near('=ACOTH(6)', 0.168236118, 1e-9);
    expect(calc('=COT(0)')).toBe(err('#DIV/0!'));
    expect(calc('=CSC(0)')).toBe(err('#DIV/0!'));
    expect(calc('=COTH(0)')).toBe(err('#DIV/0!'));
    expect(calc('=ACOTH(0.5)')).toBe(err('#NUM!'));
  });

  it('converts between degrees and radians, over arrays too', () => {
    const { rows, near } = mathSheet();
    near('=DEGREES(PI())', 180);
    near('=RADIANS(270)', 4.71238898038469);
    expect(rows('=DEGREES({0,1})')).toEqual([[0, 180 / Math.PI]]);
  });
});
