import { describe, expect, it } from 'vitest';

import { cellError, isCellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import { formatComplex, parseComplex } from './complex';

const err = cellError;

describe('complex numbers', () => {
  const { host, calc } = setupEvaluator();

  /** Expects a formula to give a complex number close to re + im·i (to 13 decimals). */
  const close = (formula: string, re: number, im: number, suffix = 'i') => {
    const result = calc(formula);
    expect(typeof result).toBe('string');
    const z = parseComplex(result as string);
    if (isCellError(z)) throw new Error(`${formula} gave ${JSON.stringify(result)}`);
    expect(z.re).toBeCloseTo(re, 13);
    expect(z.im).toBeCloseTo(im, 13);
    if (z.im !== 0) expect(z.suffix).toBe(suffix);
  };

  it('reads and writes Excel’s complex text', () => {
    expect(parseComplex('3+4i')).toEqual({ re: 3, im: 4, suffix: 'i' });
    expect(parseComplex('-i')).toEqual({ re: 0, im: -1, suffix: 'i' });
    expect(parseComplex('5j')).toEqual({ re: 0, im: 5, suffix: 'j' });
    expect(parseComplex('2.5E-3-1.2i')).toEqual({ re: 0.0025, im: -1.2, suffix: 'i' });
    expect(parseComplex('1e+3i')).toEqual({ re: 0, im: 1000, suffix: 'i' });
    expect(parseComplex('7')).toEqual({ re: 7, im: 0 });
    expect(parseComplex('4-j')).toEqual({ re: 4, im: -1, suffix: 'j' });
    expect(parseComplex('3+4')).toBe(err('#NUM!'));
    expect(parseComplex('3+4I')).toBe(err('#NUM!'));
    expect(parseComplex('i3')).toBe(err('#NUM!'));
    expect(parseComplex(true)).toBe(err('#VALUE!'));
    expect(formatComplex(0, 0)).toBe('0');
    expect(formatComplex(1, 1)).toBe('1+i');
    expect(formatComplex(1, -1, 'j')).toBe('1-j');
    expect(formatComplex(0, -2.5)).toBe('-2.5i');
    expect(formatComplex(6.123233995736766e-17, 1)).toBe('6.12323399573677E-17+i');
  });

  it('builds and takes apart complex numbers', () => {
    expect(calc('=COMPLEX(3,4)')).toBe('3+4i');
    expect(calc('=COMPLEX(3,4,"j")')).toBe('3+4j');
    expect(calc('=COMPLEX(0,1)')).toBe('i');
    expect(calc('=COMPLEX(1,0)')).toBe('1');
    expect(calc('=COMPLEX(1,1,"k")')).toBe(err('#VALUE!'));
    expect(calc('=COMPLEX(1,1,"I")')).toBe(err('#VALUE!'));
    expect(calc('=COMPLEX("a",1)')).toBe(err('#VALUE!'));
    expect(calc('=IMREAL("6-9i")')).toBe(6);
    expect(calc('=IMAGINARY("3+4i")')).toBe(4);
    expect(calc('=IMAGINARY("0-j")')).toBe(-1);
    expect(calc('=IMAGINARY(4)')).toBe(0);
    expect(calc('=IMABS("5+12i")')).toBe(13);
    expect(calc('=IMARGUMENT("3+4i")')).toBeCloseTo(0.92729522, 8);
    expect(calc('=IMARGUMENT(0)')).toBe(err('#DIV/0!'));
    expect(calc('=IMCONJUGATE("3+4i")')).toBe('3-4i');
    expect(calc('=IMREAL("x")')).toBe(err('#NUM!'));
  });

  it('does arithmetic', () => {
    expect(calc('=IMSUM("3+4i","5-3i")')).toBe('8+i');
    expect(calc('=IMSUB("13+4i","5+3i")')).toBe('8+i');
    expect(calc('=IMPRODUCT("3+4i","5-3i")')).toBe('27+11i');
    expect(calc('=IMPRODUCT("1+2i",30)')).toBe('30+60i');
    expect(calc('=IMDIV("-238+240i","10+24i")')).toBe('5+12i');
    expect(calc('=IMDIV("1+i",0)')).toBe(err('#NUM!'));
    expect(calc('=IMSUM("1+i","1+j")')).toBe(err('#VALUE!'));
    expect(calc('=IMSUM("1+j",2)')).toBe('3+j');
    host.set('B1', '1+i');
    host.set('B2', '2-3i');
    host.set('B4', 4);
    expect(calc('=IMSUM(B1:B4)')).toBe('7-2i');
    expect(calc('=IMSUM({"1+i","i"})')).toBe('1+2i');
    expect(calc('=IMPRODUCT(B1:B2)')).toBe('5-i');
    close('=IMPOWER("2+3i",3)', -46, 9);
    expect(calc('=IMPOWER(0,0)')).toBe(err('#NUM!'));
    expect(calc('=IMPOWER(0,2)')).toBe('0');
    close('=IMSQRT("1+i")', 1.09868411346781, 0.455089860562227);
    expect(calc('=IMSQRT("-1")')).toBe('6.12323399573677E-17+i');
  });

  it('takes exponentials, logarithms and trigonometric functions', () => {
    close('=IMEXP("1+i")', 1.46869393991589, 2.28735528717884);
    close('=IMLN("3+4i")', 1.6094379124341, 0.927295218001612);
    close('=IMLOG10("3+4i")', 0.698970004336019, 0.402719196273373);
    close('=IMLOG2("3+4i")', 2.32192809488736, 1.33780421245098);
    expect(calc('=IMLN(0)')).toBe(err('#NUM!'));
    close('=IMSIN("4+3i")', -7.61923172032141, -6.548120040911);
    close('=IMCOS("1+i")', 0.833730025131149, -0.988897705762865);
    close('=IMTAN("4+3i")', 0.00490825806749606, 1.00070953606723);
    close('=IMCOT("4+3i")', 0.0049011823943045, -0.999266927805902);
    close('=IMSEC("4+3i")', -0.0652940278579471, -0.0752249603027732);
    close('=IMCSC("4+3i")', -0.0754898329158637, 0.0648774713706355);
    close('=IMSINH("4+3i")', -27.0168132580039, 3.85373803791938);
    close('=IMCOSH("4+3i")', -27.0349456030742, 3.85115333481178);
    close('=IMSECH("4+3i")', -0.0362534969158689, -0.00516434460775318);
    close('=IMCSCH("4+3i")', -0.036275889628626, -0.0051744731840194);
    close('=IMSIN("1+j")', 1.29845758141598, 0.634963914784736, 'j');
    expect(calc('=IMCOT(0)')).toBe(err('#NUM!'));
  });
});
