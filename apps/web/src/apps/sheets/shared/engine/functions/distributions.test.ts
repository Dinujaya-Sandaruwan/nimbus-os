import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

// Values with few digits are Excel's help pages; the rest are closed forms
// (t with 1 or 2 degrees of freedom, chi-squared with 2, F with 2 and 2).

describe('normal and lognormal distributions', () => {
  it('gives the normal density, distribution and inverse', () => {
    const { calc, near } = mathSheet();
    near('=NORM.DIST(42,40,1.5,TRUE)', 0.9087888, 1e-7);
    near('=NORMDIST(42,40,1.5,FALSE)', 0.10934005, 1e-8);
    near('=NORM.S.DIST(1,TRUE)', 0.8413447460685429);
    near('=NORM.S.DIST(-1.96,TRUE)', 0.024997895148220435);
    near('=NORM.S.DIST(1.333333,FALSE)', 0.164010148, 1e-9);
    near('=NORMSDIST(1.333333)', 0.908788726, 1e-9);
    near('=NORM.S.INV(0.975)', 1.959963984540054);
    near('=NORMSINV(0.908789)', 1.3333347, 1e-7);
    near('=NORM.S.INV(1E-300)', -37.0471, 1e-5);
    near('=NORM.INV(0.908789,40,1.5)', 42.000002, 1e-7);
    near('=NORMINV(0.5,3,2)', 3);
    near('=PHI(0.75)', 0.301137432, 1e-9);
    near('=GAUSS(2)', 0.47724987, 1e-8);
    expect(calc('=NORM.DIST(1,0,0,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=NORM.S.INV(0)')).toBe(err('#NUM!'));
    expect(calc('=NORM.INV(1,0,1)')).toBe(err('#NUM!'));
  });

  it('gives the lognormal distribution and inverse', () => {
    const { calc, near } = mathSheet();
    near('=LOGNORM.DIST(4,3.5,1.2,TRUE)', 0.0390836, 1e-7);
    near('=LOGNORM.DIST(4,3.5,1.2,FALSE)', 0.0176176, 1e-7);
    near('=LOGNORMDIST(4,3.5,1.2)', 0.0390836, 1e-7);
    near('=LOGNORM.INV(0.039084,3.5,1.2)', 4.0000252, 1e-7);
    near('=LOGINV(0.039084,3.5,1.2)', 4.0000252, 1e-7);
    expect(calc('=LOGNORM.DIST(0,3.5,1.2,TRUE)')).toBe(err('#NUM!'));
  });

  it('gives confidence intervals', () => {
    const { calc, near } = mathSheet();
    near('=CONFIDENCE.NORM(0.05,2.5,50)', 0.692952, 1e-6);
    near('=CONFIDENCE(0.05,2.5,50)', 0.692952, 1e-6);
    near('=CONFIDENCE.T(0.05,1,50)', 0.284196855, 1e-9);
    expect(calc('=CONFIDENCE.T(0.05,1,1)')).toBe(err('#DIV/0!'));
    expect(calc('=CONFIDENCE.NORM(1,1,1)')).toBe(err('#NUM!'));
  });
});

describe("Student's t distribution", () => {
  it('gives the distribution, its tails and its density', () => {
    const { calc, near } = mathSheet();
    near('=T.DIST(60,1,TRUE)', 0.5 + Math.atan(60) / Math.PI);
    near('=T.DIST(-3,1,TRUE)', 0.5 + Math.atan(-3) / Math.PI);
    near('=T.DIST(1.5,2,TRUE)', 0.5 + 1.5 / (2 * Math.sqrt(2 + 1.5 ** 2)));
    near('=T.DIST(1E-9,2,TRUE)', 0.5 + 1e-9 / (2 * Math.sqrt(2)));
    near('=T.DIST(8,3,FALSE)', 0.00073691, 1e-8);
    near('=T.DIST(0.5,1,FALSE)', 1 / (Math.PI * 1.25));
    near('=T.DIST.2T(1.959999998,60)', 0.05464493, 1e-8);
    near('=T.DIST.RT(1.959999998,60)', 0.027322465, 1e-9);
    near('=TDIST(1.959999998,60,2)', 0.05464493, 1e-8);
    near('=TDIST(1.959999998,60,1)', 0.027322465, 1e-9);
    near('=T.DIST.RT(1000,1)', 0.5 - Math.atan(1000) / Math.PI);
    near('=T.DIST(60,1.9,TRUE)', 0.5 + Math.atan(60) / Math.PI);
    expect(calc('=T.DIST(1,0,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=T.DIST.2T(-1,3)')).toBe(err('#NUM!'));
    expect(calc('=TDIST(1,3,3)')).toBe(err('#NUM!'));
  });

  it('gives inverses', () => {
    const { calc, near } = mathSheet();
    near('=T.INV(0.75,2)', Math.sqrt(2 / 3));
    near('=T.INV(0.25,2)', -Math.sqrt(2 / 3));
    near('=T.INV(0.9,1)', Math.tan(Math.PI * 0.4));
    near('=T.INV(1E-10,1)', -1 / Math.tan(Math.PI * 1e-10));
    near('=T.INV.2T(0.546449,60)', 0.606533, 1e-6);
    near('=TINV(0.546449,60)', 0.606533, 1e-6);
    expect(calc('=T.INV.2T(1,5)')).toBe(0);
    expect(calc('=T.INV(0,5)')).toBe(err('#NUM!'));
    expect(calc('=T.INV(1,5)')).toBe(err('#NUM!'));
  });
});

describe('chi-squared and F distributions', () => {
  it('gives the chi-squared distribution and inverse', () => {
    const { calc, near } = mathSheet();
    near('=CHISQ.DIST(0.5,1,TRUE)', 0.52049988, 1e-8);
    near('=CHISQ.DIST(2,3,FALSE)', 0.20755375, 1e-8);
    near('=CHISQ.DIST(3,2,TRUE)', -Math.expm1(-1.5));
    near('=CHISQ.DIST(3,2,FALSE)', Math.exp(-1.5) / 2);
    near('=CHISQ.DIST.RT(3,2)', Math.exp(-1.5));
    near('=CHISQ.DIST.RT(200,2)', Math.exp(-100));
    near('=CHIDIST(18.307,10)', 0.0500006, 1e-7);
    near('=CHISQ.INV(0.93,1)', 3.283020287, 1e-9);
    near('=CHISQ.INV(0.6,2)', 1.832581464, 1e-9);
    near('=CHISQ.INV.RT(0.050001,10)', 18.30697346, 1e-9);
    near('=CHIINV(0.25,2)', -2 * Math.log(0.25));
    expect(calc('=CHISQ.INV(0,4)')).toBe(0);
    expect(calc('=CHISQ.DIST(-1,2,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=CHIINV(0,2)')).toBe(err('#NUM!'));
  });

  it('gives the F distribution and inverse', () => {
    const { calc, near } = mathSheet();
    near('=F.DIST(15.2069,6,4,TRUE)', 0.99, 1e-6);
    near('=F.DIST(15.2069,6,4,FALSE)', 0.0012238, 1e-7);
    near('=F.DIST(3,2,2,TRUE)', 0.75);
    near('=F.DIST(3,2,2,FALSE)', 1 / 16);
    near('=F.DIST.RT(15.2069,6,4)', 0.01, 1e-6);
    near('=FDIST(3,2,2)', 0.25);
    near('=F.INV(0.01,6,4)', 0.10930991, 1e-8);
    near('=F.INV(0.75,2,2)', 3);
    near('=F.INV.RT(0.01,6,4)', 15.20686, 1e-6);
    near('=FINV(0.01,6,4)', 15.20686, 1e-6);
    near('=FINV(0.001,2,2)', 999);
    expect(calc('=F.DIST(1,0,2,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=F.INV(1,2,2)')).toBe(err('#NUM!'));
  });
});
