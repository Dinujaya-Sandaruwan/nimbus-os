import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

// Values with few digits are Excel's help pages; the rest are exact.

describe('counting distributions', () => {
  it('gives binomial probabilities', () => {
    const { calc, near } = mathSheet();
    near('=BINOM.DIST(6,10,0.5,FALSE)', 210 / 1024);
    near('=BINOMDIST(6,10,0.5,TRUE)', 848 / 1024);
    // Past a thousand trials the incomplete beta takes over from summing.
    near('=BINOM.DIST(600,1200,0.5,TRUE)-BINOM.DIST(600,1200,0.5,FALSE)/2', 0.5);
    near('=BINOM.DIST.RANGE(60,0.75,48)', 0.083974967, 1e-9);
    near('=BINOM.DIST.RANGE(60,0.75,45,50)', 0.523629793, 1e-9);
    expect(calc('=BINOM.INV(6,0.5,0.75)')).toBe(4);
    expect(calc('=CRITBINOM(6,0.5,0)')).toBe(0);
    expect(calc('=CRITBINOM(6,0.5,1)')).toBe(6);
    expect(calc('=BINOM.DIST(0,10,0,FALSE)')).toBe(1);
    expect(calc('=BINOM.DIST(11,10,0.5,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=BINOM.DIST.RANGE(10,0.5,6,5)')).toBe(err('#NUM!'));
    expect(calc('=BINOM.INV(6,1.5,0.5)')).toBe(err('#NUM!'));
  });

  it('gives negative binomial and hypergeometric probabilities', () => {
    const { calc, near } = mathSheet();
    near('=NEGBINOM.DIST(10,5,0.25,TRUE)', 0.3135141, 1e-7);
    near('=NEGBINOM.DIST(10,5,0.25,FALSE)', 0.0550487, 1e-7);
    near('=NEGBINOMDIST(10,5,0.25)', 0.05504866, 1e-8);
    near('=HYPGEOM.DIST(1,4,8,20,FALSE)', 1760 / 4845);
    near('=HYPGEOM.DIST(1,4,8,20,TRUE)', 2255 / 4845);
    near('=HYPGEOMDIST(1,4,8,20)', 1760 / 4845);
    expect(calc('=NEGBINOM.DIST(1,0,0.5,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=HYPGEOM.DIST(5,4,8,20,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=HYPGEOMDIST(1,21,8,20)')).toBe(err('#NUM!'));
  });

  it('gives Poisson probabilities', () => {
    const { calc, near } = mathSheet();
    near('=POISSON.DIST(2,5,TRUE)', 18.5 * Math.exp(-5));
    near('=POISSON(2,5,FALSE)', 12.5 * Math.exp(-5));
    near('=POISSON.DIST(1000,1000,FALSE)', 0.012614611348721, 1e-9);
    expect(calc('=POISSON.DIST(0,0,FALSE)')).toBe(1);
    expect(calc('=POISSON.DIST(-1,5,TRUE)')).toBe(err('#NUM!'));
  });
});

describe('gamma, beta and other continuous distributions', () => {
  it('gives the gamma function and its logarithm', () => {
    const { calc, near } = mathSheet();
    near('=GAMMA(2.5)', 0.75 * Math.sqrt(Math.PI));
    near('=GAMMA(0.5)', Math.sqrt(Math.PI));
    near('=GAMMA(-3.75)', 0.267866129, 1e-9);
    expect(calc('=GAMMA(5)')).toBe(24);
    expect(calc('=GAMMA(0)')).toBe(err('#NUM!'));
    expect(calc('=GAMMA(-2)')).toBe(err('#NUM!'));
    expect(calc('=GAMMA(172)')).toBe(err('#NUM!'));
    near('=GAMMALN(4)', Math.log(6));
    expect(calc('=GAMMALN(1)')).toBe(0);
    near('=GAMMALN.PRECISE(4.5)', Math.log(11.63172839656745));
    expect(calc('=GAMMALN(0)')).toBe(err('#NUM!'));
  });

  it('gives the exponential, gamma and Weibull distributions', () => {
    const { calc, near } = mathSheet();
    near('=EXPON.DIST(0.2,10,TRUE)', -Math.expm1(-2));
    near('=EXPONDIST(0.2,10,FALSE)', 10 * Math.exp(-2));
    near('=GAMMA.DIST(10.00001131,9,2,FALSE)', 0.032639, 1e-6);
    near('=GAMMA.DIST(10.00001131,9,2,TRUE)', 0.068094, 1e-6);
    near('=GAMMADIST(3,1,2,TRUE)', -Math.expm1(-1.5));
    near('=GAMMA.INV(0.068094,9,2)', 10.0000112, 1e-7);
    near('=GAMMAINV(1-EXP(-1.5),1,2)', 3);
    near('=WEIBULL.DIST(105,20,100,TRUE)', 0.929581, 1e-6);
    near('=WEIBULL(105,20,100,FALSE)', 0.035589, 1e-6);
    expect(calc('=EXPON.DIST(1,0,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=GAMMA.DIST(-1,9,2,TRUE)')).toBe(err('#NUM!'));
    expect(calc('=WEIBULL.DIST(1,0,1,TRUE)')).toBe(err('#NUM!'));
  });

  it('gives the beta distribution over any interval', () => {
    const { calc, near } = mathSheet();
    near('=BETA.DIST(2,8,10,TRUE,1,3)', 0.6854706, 1e-7);
    near('=BETA.DIST(2,8,10,FALSE,1,3)', 1.4837646, 1e-7);
    near('=BETADIST(2,8,10,1,3)', 0.6854706, 1e-7);
    near('=BETA.DIST(0.3,2,1,TRUE)', 0.09);
    near('=BETA.DIST(0.3,2,1,FALSE)', 0.6);
    near('=BETA.INV(0.685470581,8,10,1,3)', 2, 1e-8);
    near('=BETAINV(0.25,2,1)', 0.5);
    expect(calc('=BETA.DIST(4,8,10,TRUE,1,3)')).toBe(err('#NUM!'));
    expect(calc('=BETA.INV(0,8,10)')).toBe(err('#NUM!'));
  });
});
