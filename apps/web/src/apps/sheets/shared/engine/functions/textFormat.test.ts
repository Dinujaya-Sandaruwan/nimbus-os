import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

describe('TEXT', () => {
  it('shows a value through a number format', () => {
    const { calc, host } = setupEvaluator();
    expect(calc('=TEXT(1234.567,"$#,##0.00")')).toBe('$1,234.57');
    expect(calc('=TEXT(0.285,"0.0%")')).toBe('28.5%');
    expect(calc('=TEXT(44927,"mm/dd/yyyy")')).toBe('01/01/2023');
    expect(calc('=TEXT(44927.5,"dddd h AM/PM")')).toBe('Sunday 12 PM');
    expect(calc('=TEXT(1234567890123,"General")')).toBe('1.23457E+12');
    expect(calc('=TEXT(-5,"0;(0)")')).toBe('(5)');
    expect(calc('=TEXT(5,"0_)")')).toBe('5 ');
    expect(calc('=TEXT("1234","#,##0")')).toBe('1,234');
    expect(calc('=TEXT("3/4/2026","yyyy")')).toBe('2026');
    expect(calc('=TEXT("abc","0")')).toBe('abc');
    expect(calc('=TEXT("abc","@!")')).toBe('abc!');
    expect(calc('=TEXT(TRUE,"0")')).toBe('TRUE');
    expect(calc('=TEXT(B1,"0.00")')).toBe('0.00');
    expect(calc('=TEXT(5,"")')).toBe('');
    expect(calc('=TEXT(-1,"yyyy")')).toBe(err('#VALUE!'));
    expect(calc('=TEXT(1,"[Red")')).toBe(err('#VALUE!'));
    expect(calc('=TEXT(1/0,"0")')).toBe(err('#DIV/0!'));
    host.set('B2', 0.5);
    expect(calc('=TEXT(B2,"h:mm")')).toBe('12:00');
  });
});

describe('reading numbers from text', () => {
  it('reads what a cell would: numbers, currency, percentages, dates and times', () => {
    const { calc } = setupEvaluator();
    expect(calc('=VALUE("$1,000")')).toBe(1000);
    expect(calc('=VALUE("16:48:00")-VALUE("12:00:00")')).toBeCloseTo(0.2, 12);
    expect(calc('=VALUE("3/4/2026")')).toBe(46085);
    expect(calc('=VALUE("12%")')).toBe(0.12);
    expect(calc('=VALUE(" 42 ")')).toBe(42);
    expect(calc('=VALUE(7)')).toBe(7);
    expect(calc('=VALUE(B1)')).toBe(0);
    expect(calc('=VALUE("abc")')).toBe(err('#VALUE!'));
    expect(calc('=VALUE("")')).toBe(err('#VALUE!'));
    expect(calc('=VALUE(TRUE)')).toBe(err('#VALUE!'));
  });

  it('reads numbers with any separators', () => {
    const { calc } = setupEvaluator();
    expect(calc('=NUMBERVALUE("2.500,27",",",".")')).toBe(2500.27);
    expect(calc('=NUMBERVALUE("3.5%")')).toBe(0.035);
    expect(calc('=NUMBERVALUE("9%%")')).toBeCloseTo(0.0009, 15);
    expect(calc('=NUMBERVALUE(" 3 000 ")')).toBe(3000);
    expect(calc('=NUMBERVALUE("1,2,3.5")')).toBe(123.5);
    expect(calc('=NUMBERVALUE("")')).toBe(0);
    expect(calc('=NUMBERVALUE("-1e3")')).toBe(-1000);
    expect(calc('=NUMBERVALUE("1.2.3")')).toBe(err('#VALUE!'));
    expect(calc('=NUMBERVALUE("1.2,3")')).toBe(err('#VALUE!'));
    expect(calc('=NUMBERVALUE("1,5",",",",")')).toBe(err('#VALUE!'));
    expect(calc('=NUMBERVALUE("abc")')).toBe(err('#VALUE!'));
  });
});

describe('numbers as text', () => {
  it('rounds and adds commas with FIXED', () => {
    const { calc } = setupEvaluator();
    expect(calc('=FIXED(1234.567,1)')).toBe('1,234.6');
    expect(calc('=FIXED(1234.567,-1)')).toBe('1,230');
    expect(calc('=FIXED(-1234.567,-1,TRUE)')).toBe('-1230');
    expect(calc('=FIXED(44.332)')).toBe('44.33');
    expect(calc('=FIXED(2.5,0)')).toBe('3');
    expect(calc('=FIXED(1,128)')).toBe(err('#VALUE!'));
    expect(calc('=FIXED("x")')).toBe(err('#VALUE!'));
  });

  it('shows currency with DOLLAR', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DOLLAR(1234.567,2)')).toBe('$1,234.57');
    expect(calc('=DOLLAR(1234.567,-2)')).toBe('$1,200');
    expect(calc('=DOLLAR(-1234.567,-2)')).toBe('($1,200)');
    expect(calc('=DOLLAR(-0.123,4)')).toBe('($0.1230)');
    expect(calc('=DOLLAR(99.888)')).toBe('$99.89');
  });

  it('spells values and arrays', () => {
    const { calc, host } = setupEvaluator();
    expect(calc('=VALUETOTEXT("Hello")')).toBe('Hello');
    expect(calc('=VALUETOTEXT("Hello",1)')).toBe('"Hello"');
    expect(calc('=VALUETOTEXT(1/0)')).toBe('#DIV/0!');
    expect(calc('=VALUETOTEXT(TRUE,1)')).toBe('TRUE');
    expect(calc('=VALUETOTEXT(1.5)')).toBe('1.5');
    expect(calc('=VALUETOTEXT(1,2)')).toBe(err('#VALUE!'));
    expect(calc('=ARRAYTOTEXT({TRUE,"a";1,#N/A})')).toBe('TRUE, a, 1, #N/A');
    expect(calc('=ARRAYTOTEXT({TRUE,"a";1,#N/A},1)')).toBe('{TRUE,"a";1,#N/A}');
    host.set('B1', 'x');
    host.set('B2', 2);
    expect(calc('=ARRAYTOTEXT(B1:B2,1)')).toBe('{"x";2}');
    expect(calc('=ARRAYTOTEXT(5)')).toBe('5');
    expect(calc('=ARRAYTOTEXT(B1:B2,-1)')).toBe(err('#VALUE!'));
  });

  it('spells baht in Thai', () => {
    const { calc } = setupEvaluator();
    expect(calc('=BAHTTEXT(1234)')).toBe('หนึ่งพันสองร้อยสามสิบสี่บาทถ้วน');
    expect(calc('=BAHTTEXT(21.25)')).toBe('ยี่สิบเอ็ดบาทยี่สิบห้าสตางค์');
    expect(calc('=BAHTTEXT(0)')).toBe('ศูนย์บาทถ้วน');
    expect(calc('=BAHTTEXT(0.5)')).toBe('ห้าสิบสตางค์');
    expect(calc('=BAHTTEXT(2000000)')).toBe('สองล้านบาทถ้วน');
    expect(calc('=BAHTTEXT(-11)')).toBe('ลบสิบเอ็ดบาทถ้วน');
  });
});
