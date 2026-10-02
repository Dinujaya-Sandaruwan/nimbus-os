import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import { besselJ, besselK, besselY, erf, erfc } from './engineering';

const err = cellError;

/** Expects `actual` to agree with `expected` to `digits` significant digits. */
function near(actual: unknown, expected: number, digits = 13) {
  expect(typeof actual).toBe('number');
  const scale = Math.max(Math.abs(expected), Number.MIN_VALUE);
  expect(Math.abs((actual as number) - expected) / scale).toBeLessThan(10 ** -digits);
}

describe('error function', () => {
  const { calc } = setupEvaluator();

  it('matches Excel’s examples', () => {
    expect(calc('=ERF(0.745)')).toBeCloseTo(0.70792892, 8);
    expect(calc('=ERF(1)')).toBeCloseTo(0.84270079, 8);
    expect(calc('=ERF.PRECISE(0.745)')).toBeCloseTo(0.70792892, 8);
    expect(calc('=ERFC(1)')).toBeCloseTo(0.15729921, 8);
    expect(calc('=ERFC.PRECISE(1)')).toBeCloseTo(0.15729921, 8);
    expect(calc('=ERF(0,1)')).toBeCloseTo(0.84270079, 8);
    expect(calc('=ERF(1,0)')).toBeCloseTo(-0.84270079, 8);
    expect(calc('=ERF(TRUE)')).toBe(err('#VALUE!'));
  });

  it('keeps about 15 digits everywhere', () => {
    near(erf(1), 0.8427007929497149);
    near(erf(0.5), 0.5204998778130465);
    near(erf(-0.5), -0.5204998778130465);
    near(erf(3), 0.9999779095030014);
    near(erfc(2), 0.004677734981047266);
    near(erfc(3), 2.209049699858544e-5);
    near(erfc(5), 1.5374597944280349e-12);
    near(erfc(-1), 1.8427007929497148);
    near(erfc(0.1), 0.8875370839817152);
  });
});

describe('Bessel functions', () => {
  const { calc } = setupEvaluator();

  it('matches Excel’s examples', () => {
    expect(calc('=BESSELJ(1.9,2)')).toBeCloseTo(0.329925728, 8);
    expect(calc('=BESSELI(1.5,1)')).toBeCloseTo(0.981666428, 8);
    expect(calc('=BESSELK(1.5,1)')).toBeCloseTo(0.277387804, 8);
    expect(calc('=BESSELY(2.5,1)')).toBeCloseTo(0.145918138, 8);
    expect(calc('=BESSELJ(1.9,2.9)')).toBeCloseTo(0.329925728, 8);
    expect(calc('=BESSELJ(1,-1)')).toBe(err('#NUM!'));
    expect(calc('=BESSELK(0,1)')).toBe(err('#NUM!'));
    expect(calc('=BESSELY(-1,1)')).toBe(err('#NUM!'));
    expect(calc('=BESSELJ("a",1)')).toBe(err('#VALUE!'));
    expect(calc('=BESSELI(-1,1)')).toBeCloseTo(-0.565159103992485, 12);
  });

  it('is accurate for small and large arguments', () => {
    near(besselJ(1, 0), 0.7651976865579666);
    near(besselJ(10, 1), 0.04347274616886144, 11);
    near(besselJ(30, 0), -0.0863679835810403, 11);
    near(besselJ(1, 5), 2.497577302112344e-4);
    near(besselJ(-1, 1), -0.44005058574493355);
    near(besselY(1, 0), 0.08825696421567697, 12);
    near(besselY(1, 1), -0.7812128213002887, 12);
    near(besselY(10, 0), 0.05567116728359939, 11);
    near(besselY(0.01, 0), -3.005455637083646, 12);
    near(besselK(1, 0), 0.42102443824070834, 12);
    near(besselK(1, 1), 0.6019072301972346, 12);
    near(besselK(0.01, 0), 4.721244730161095, 12);
    expect(calc('=BESSELI(1,0)')).toBeCloseTo(1.2660658777520082, 14);
  });
});
