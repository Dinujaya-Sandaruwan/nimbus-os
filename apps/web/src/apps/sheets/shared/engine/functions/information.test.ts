import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

describe('IS functions', () => {
  it('tell the kind of a value, errors included', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 'text');
    host.set('B2', 5);
    host.set('B3', true);
    host.set('B4', err('#N/A'));
    host.set('B5', err('#REF!'));
    host.set('B6', '');
    expect(calc('=ISBLANK(B9)')).toBe(true);
    expect(calc('=ISBLANK(B6)')).toBe(false);
    expect(calc('=ISBLANK("")')).toBe(false);
    expect(calc('=ISNUMBER(B2)')).toBe(true);
    expect(calc('=ISNUMBER("5")')).toBe(false);
    expect(calc('=ISTEXT(B1)')).toBe(true);
    expect(calc('=ISTEXT(B9)')).toBe(false);
    expect(calc('=ISNONTEXT(B9)')).toBe(true);
    expect(calc('=ISNONTEXT(B1)')).toBe(false);
    expect(calc('=ISNONTEXT(B4)')).toBe(true);
    expect(calc('=ISLOGICAL(B3)')).toBe(true);
    expect(calc('=ISLOGICAL(1)')).toBe(false);
    expect(calc('=ISERROR(B4)')).toBe(true);
    expect(calc('=ISERROR(B2)')).toBe(false);
    expect(calc('=ISERR(B4)')).toBe(false);
    expect(calc('=ISERR(B5)')).toBe(true);
    expect(calc('=ISNA(B4)')).toBe(true);
    expect(calc('=ISNA(B5)')).toBe(false);
    expect(calc('=ISERROR(LAMBDA(x,x))')).toBe(true);
  });

  it('spill over ranges and arrays', () => {
    const { rows, host } = setupEvaluator();
    host.set('B1', 1);
    host.set('B3', 'x');
    expect(rows('=ISBLANK(B1:B3)')).toEqual([[false], [true], [false]]);
    expect(rows('=ISNUMBER({1,"1",TRUE})')).toEqual([[true, false, false]]);
    expect(rows('=ISNA({1,#N/A})')).toEqual([[false, true]]);
  });

  it('ISEVEN and ISODD truncate, read numeric text and refuse logicals', () => {
    const { calc } = setupEvaluator();
    expect(calc('=ISEVEN(-1)')).toBe(false);
    expect(calc('=ISEVEN(2.5)')).toBe(true);
    expect(calc('=ISEVEN(5)')).toBe(false);
    expect(calc('=ISODD(-1)')).toBe(true);
    expect(calc('=ISODD(2.9)')).toBe(false);
    expect(calc('=ISODD("3")')).toBe(true);
    expect(calc('=ISEVEN(B9)')).toBe(true);
    expect(calc('=ISEVEN(TRUE)')).toBe(err('#VALUE!'));
    expect(calc('=ISEVEN("a")')).toBe(err('#VALUE!'));
    expect(calc('=ISODD(1/0)')).toBe(err('#DIV/0!'));
  });

  it('ISREF is true for references only', () => {
    const { calc } = setupEvaluator();
    expect(calc('=ISREF(B1)')).toBe(true);
    expect(calc('=ISREF(B1:C3)')).toBe(true);
    expect(calc('=ISREF(INDEX(B1:B3,2))')).toBe(true);
    expect(calc('=ISREF(1)')).toBe(false);
    expect(calc('=ISREF("B1")')).toBe(false);
    expect(calc('=ISREF(1/0)')).toBe(false);
  });
});

describe('N, NA, TYPE and ERROR.TYPE', () => {
  it('N turns a value into a number', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 7);
    host.set('B2', 'Even');
    host.set('B3', true);
    host.set('B4', 36892);
    expect(calc('=N(B1)')).toBe(7);
    expect(calc('=N(B2)')).toBe(0);
    expect(calc('=N(B3)')).toBe(1);
    expect(calc('=N(B4)')).toBe(36892);
    expect(calc('=N("7")')).toBe(0);
    expect(calc('=N(FALSE)')).toBe(0);
    expect(calc('=N(B9)')).toBe(0);
    expect(calc('=N(1/0)')).toBe(err('#DIV/0!'));
  });

  it('NA gives #N/A', () => {
    const { calc } = setupEvaluator();
    expect(calc('=NA()')).toBe(err('#N/A'));
    expect(calc('=ISNA(NA())')).toBe(true);
  });

  it('TYPE numbers the kind of a value', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 'Smith');
    expect(calc('=TYPE(B1)')).toBe(2);
    expect(calc('=TYPE("Mr. "&B1)')).toBe(2);
    expect(calc('=TYPE(2+B1)')).toBe(16);
    expect(calc('=TYPE({1,2;3,4})')).toBe(64);
    expect(calc('=TYPE(B9)')).toBe(1);
    expect(calc('=TYPE(1)')).toBe(1);
    expect(calc('=TYPE(TRUE)')).toBe(4);
    expect(calc('=TYPE(B1:B2)')).toBe(64);
    expect(calc('=TYPE(LAMBDA(x,x))')).toBe(128);
  });

  it('ERROR.TYPE numbers errors and is #N/A for anything else', () => {
    const { calc, rows } = setupEvaluator();
    expect(calc('=ERROR.TYPE(#NULL!)')).toBe(1);
    expect(calc('=ERROR.TYPE(1/0)')).toBe(2);
    expect(calc('=ERROR.TYPE(#VALUE!)')).toBe(3);
    expect(calc('=ERROR.TYPE(#REF!)')).toBe(4);
    expect(calc('=ERROR.TYPE(#NAME?)')).toBe(5);
    expect(calc('=ERROR.TYPE(#NUM!)')).toBe(6);
    expect(calc('=ERROR.TYPE(NA())')).toBe(7);
    expect(calc('=ERROR.TYPE(#SPILL!)')).toBe(9);
    expect(calc('=ERROR.TYPE(#CALC!)')).toBe(14);
    expect(calc('=ERROR.TYPE(1)')).toBe(err('#N/A'));
    expect(rows('=ERROR.TYPE({1,#N/A})')).toEqual([[err('#N/A'), 7]]);
  });
});
