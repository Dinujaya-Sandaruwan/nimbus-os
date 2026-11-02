import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('Roman numerals', () => {
  it('writes numbers in each form', () => {
    const { calc } = mathSheet();
    expect(calc('=ROMAN(499,0)')).toBe('CDXCIX');
    expect(calc('=ROMAN(499,1)')).toBe('LDVLIV');
    expect(calc('=ROMAN(499,2)')).toBe('XDIX');
    expect(calc('=ROMAN(499,3)')).toBe('VDIV');
    expect(calc('=ROMAN(499,4)')).toBe('ID');
    expect(calc('=ROMAN(499,TRUE)')).toBe('CDXCIX');
    expect(calc('=ROMAN(499,FALSE)')).toBe('ID');
    expect(calc('=ROMAN(1999)')).toBe('MCMXCIX');
    expect(calc('=ROMAN(1999,4)')).toBe('MIM');
    expect(calc('=ROMAN(3999)')).toBe('MMMCMXCIX');
    expect(calc('=ROMAN(2024.9)')).toBe('MMXXIV');
    expect(calc('=ROMAN(0)')).toBe('');
    expect(calc('=ROMAN(4000)')).toBe(err('#VALUE!'));
    expect(calc('=ROMAN(-1)')).toBe(err('#VALUE!'));
    expect(calc('=ROMAN(5,5)')).toBe(err('#VALUE!'));
  });

  it('reads them back', () => {
    const { calc } = mathSheet();
    expect(calc('=ARABIC("LVII")')).toBe(57);
    expect(calc('=ARABIC("mcmxii")')).toBe(1912);
    expect(calc('=ARABIC("-MMXI")')).toBe(-2011);
    expect(calc('=ARABIC(" ID ")')).toBe(499);
    expect(calc('=ARABIC("")')).toBe(0);
    expect(calc('=ARABIC("ABC")')).toBe(err('#VALUE!'));
    expect(calc('=ARABIC(ROMAN(1234,2))')).toBe(1234);
  });
});

describe('bases', () => {
  it('writes numbers in a base', () => {
    const { calc } = mathSheet();
    expect(calc('=BASE(7,2)')).toBe('111');
    expect(calc('=BASE(100,16)')).toBe('64');
    expect(calc('=BASE(15,2,10)')).toBe('0000001111');
    expect(calc('=BASE(35,36)')).toBe('Z');
    expect(calc('=BASE(-1,2)')).toBe(err('#NUM!'));
    expect(calc('=BASE(10,37)')).toBe(err('#NUM!'));
    expect(calc('=BASE(10,2,256)')).toBe(err('#NUM!'));
  });

  it('reads numbers in a base', () => {
    const { calc } = mathSheet();
    expect(calc('=DECIMAL("FF",16)')).toBe(255);
    expect(calc('=DECIMAL(111,2)')).toBe(7);
    expect(calc('=DECIMAL("zap",36)')).toBe(45745);
    expect(calc('=DECIMAL("12",2)')).toBe(err('#NUM!'));
    expect(calc('=DECIMAL("1",1)')).toBe(err('#NUM!'));
  });
});
