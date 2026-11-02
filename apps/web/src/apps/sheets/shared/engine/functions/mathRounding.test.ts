import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('rounding', () => {
  it('rounds up and down at a number of digits', () => {
    const { calc } = mathSheet();
    expect(calc('=ROUNDUP(3.2,0)')).toBe(4);
    expect(calc('=ROUNDUP(76.9,0)')).toBe(77);
    expect(calc('=ROUNDUP(3.14159,3)')).toBe(3.142);
    expect(calc('=ROUNDUP(-3.14159,1)')).toBe(-3.2);
    expect(calc('=ROUNDUP(31415.92654,-2)')).toBe(31500);
    expect(calc('=ROUNDDOWN(3.2,0)')).toBe(3);
    expect(calc('=ROUNDDOWN(76.9,0)')).toBe(76);
    expect(calc('=ROUNDDOWN(3.14159,3)')).toBe(3.141);
    expect(calc('=ROUNDDOWN(-3.14159,1)')).toBe(-3.1);
    expect(calc('=ROUNDDOWN(31415.92654,-2)')).toBe(31400);
    expect(calc('=ROUNDDOWN(0.1*3,1)')).toBe(0.3);
    expect(calc('=ROUNDUP("x",1)')).toBe(err('#VALUE!'));
  });

  it('truncates and takes the integer part', () => {
    const { calc } = mathSheet();
    expect(calc('=TRUNC(8.9)')).toBe(8);
    expect(calc('=TRUNC(-8.9)')).toBe(-8);
    expect(calc('=TRUNC(0.45,1)')).toBe(0.4);
    expect(calc('=INT(8.9)')).toBe(8);
    expect(calc('=INT(-8.9)')).toBe(-9);
  });

  it('rounds to multiples with MROUND', () => {
    const { calc } = mathSheet();
    expect(calc('=MROUND(10,3)')).toBe(9);
    expect(calc('=MROUND(-10,-3)')).toBe(-9);
    expect(calc('=MROUND(1.3,0.2)')).toBe(1.4);
    expect(calc('=MROUND(5,-2)')).toBe(err('#NUM!'));
    expect(calc('=MROUND(5,0)')).toBe(0);
  });

  it('rounds to multiples with CEILING and FLOOR', () => {
    const { calc } = mathSheet();
    expect(calc('=CEILING(2.5,1)')).toBe(3);
    expect(calc('=CEILING(-2.5,-2)')).toBe(-4);
    expect(calc('=CEILING(-2.5,2)')).toBe(-2);
    expect(calc('=CEILING(1.5,0.1)')).toBe(1.5);
    expect(calc('=CEILING(0.234,0.01)')).toBe(0.24);
    expect(calc('=CEILING(2.5,-2)')).toBe(err('#NUM!'));
    expect(calc('=FLOOR(3.7,2)')).toBe(2);
    expect(calc('=FLOOR(-2.5,-2)')).toBe(-2);
    expect(calc('=FLOOR(-2.5,2)')).toBe(-4);
    expect(calc('=FLOOR(2.5,-2)')).toBe(err('#NUM!'));
    expect(calc('=FLOOR(1.58,0.1)')).toBe(1.5);
    expect(calc('=FLOOR(0.234,0.01)')).toBe(0.23);
    expect(calc('=FLOOR(1,0)')).toBe(err('#DIV/0!'));
  });

  it('rounds with the .MATH and .PRECISE forms', () => {
    const { calc } = mathSheet();
    expect(calc('=CEILING.MATH(24.3,5)')).toBe(25);
    expect(calc('=CEILING.MATH(6.7)')).toBe(7);
    expect(calc('=CEILING.MATH(-8.1,2)')).toBe(-8);
    expect(calc('=CEILING.MATH(-5.5,2,-1)')).toBe(-6);
    expect(calc('=FLOOR.MATH(24.3,5)')).toBe(20);
    expect(calc('=FLOOR.MATH(6.7)')).toBe(6);
    expect(calc('=FLOOR.MATH(-8.1,2)')).toBe(-10);
    expect(calc('=FLOOR.MATH(-5.5,2,-1)')).toBe(-4);
    expect(calc('=CEILING.PRECISE(4.3)')).toBe(5);
    expect(calc('=CEILING.PRECISE(-4.3)')).toBe(-4);
    expect(calc('=CEILING.PRECISE(4.3,-2)')).toBe(6);
    expect(calc('=CEILING.PRECISE(-4.3,2)')).toBe(-4);
    expect(calc('=ISO.CEILING(-4.3,-2)')).toBe(-4);
    expect(calc('=FLOOR.PRECISE(-3.2,-1)')).toBe(-4);
    expect(calc('=FLOOR.PRECISE(3.2,1)')).toBe(3);
    expect(calc('=FLOOR.PRECISE(-3.2,1)')).toBe(-4);
    expect(calc('=FLOOR.PRECISE(3.2,-1)')).toBe(3);
    expect(calc('=FLOOR.PRECISE(3.2)')).toBe(3);
  });

  it('rounds to even and odd integers away from zero', () => {
    const { calc } = mathSheet();
    expect(calc('=EVEN(1.5)')).toBe(2);
    expect(calc('=EVEN(3)')).toBe(4);
    expect(calc('=EVEN(2)')).toBe(2);
    expect(calc('=EVEN(-1)')).toBe(-2);
    expect(calc('=EVEN(0)')).toBe(0);
    expect(calc('=ODD(1.5)')).toBe(3);
    expect(calc('=ODD(3)')).toBe(3);
    expect(calc('=ODD(2)')).toBe(3);
    expect(calc('=ODD(-1)')).toBe(-1);
    expect(calc('=ODD(-2)')).toBe(-3);
    expect(calc('=ODD(0)')).toBe(1);
  });
});
