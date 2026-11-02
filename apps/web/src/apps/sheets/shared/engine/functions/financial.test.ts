import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './financial';

const err = cellError;

/** Evaluates a formula that should give a number, for toBeCloseTo. */
function num(formula: string, setup = setupEvaluator()): number {
  const result = setup.calc(formula);
  if (typeof result !== 'number') throw new Error(`${formula} gave ${JSON.stringify(result)}`);
  return result;
}

describe('time value of money', () => {
  it('works out payments as Excel does', () => {
    expect(num('=PMT(0.08/12,10,10000)')).toBeCloseTo(-1037.0320893, 6);
    expect(num('=PMT(0.06/12,18*12,0,50000)')).toBeCloseTo(-129.0811609, 6);
    expect(num('=PMT(0,10,1000)')).toBe(-100);
    expect(num('=PMT(0.1,4,1000,0,1)')).toBeCloseTo(-286.7916397, 6);
    expect(setupEvaluator().calc('=PMT(0.1,0,1000)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=PMT("x",10,1000)')).toBe(err('#VALUE!'));
  });

  it('works out future and present values', () => {
    expect(num('=FV(0.06/12,10,-200,-500,1)')).toBeCloseTo(2581.4033741, 6);
    expect(num('=FV(0.12/12,12,-1000)')).toBeCloseTo(12682.503013, 5);
    expect(num('=FV(0.11/12,35,-2000,,1)')).toBeCloseTo(82846.246372, 5);
    expect(num('=FV(0,10,-100,-1000)')).toBe(2000);
    expect(num('=PV(0.08/12,12*20,500,,0)')).toBeCloseTo(-59777.145851, 5);
    expect(num('=PV(0,10,-100)')).toBe(1000);
  });

  it('counts periods', () => {
    expect(num('=NPER(0.12/12,-100,-1000,10000,1)')).toBeCloseTo(59.6738657, 6);
    expect(num('=NPER(0.12/12,-100,-1000,10000)')).toBeCloseTo(60.0821229, 6);
    expect(num('=NPER(0.12/12,-100,-1000)')).toBeCloseTo(-9.57859409, 6);
    expect(num('=NPER(0,-100,1000)')).toBe(10);
    expect(num('=NPER(0.1,100,1000)')).toBeCloseTo(-7.2725409, 6);
    expect(setupEvaluator().calc('=NPER(0.1,-100,10000)')).toBe(err('#NUM!'));
  });

  it('splits payments into interest and principal', () => {
    expect(num('=IPMT(0.1/12,1,3*12,8000)')).toBeCloseTo(-66.6666667, 6);
    expect(num('=IPMT(0.1,3,3,8000)')).toBeCloseTo(-292.4471299, 6);
    expect(num('=IPMT(0.1,1,3,8000,0,1)')).toBe(0);
    expect(num('=PPMT(0.1/12,1,2*12,2000)')).toBeCloseTo(-75.623186, 6);
    expect(num('=PPMT(0.08,10,10,200000)')).toBeCloseTo(-27598.0534624, 5);
    expect(setupEvaluator().calc('=IPMT(0.1,0,3,8000)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=PPMT(0.1,4,3,8000)')).toBe(err('#NUM!'));
    expect(num('=ISPMT(0.1/12,1,3*12,8000)')).toBeCloseTo(-64.8148148, 6);
    expect(num('=ISPMT(0.1,1,3,8000)')).toBeCloseTo(-533.3333333, 6);
  });

  it('finds the rate by iteration', () => {
    expect(num('=RATE(4*12,-200,8000)')).toBeCloseTo(0.00770147, 8);
    expect(num('=RATE(4*12,-200,8000)*12')).toBeCloseTo(0.09241767, 8);
    expect(num('=RATE(10,-100,1000)')).toBeCloseTo(0, 8);
    expect(num('=PV(RATE(10,-100,800,0,1,0.05),10,-100,0,1)')).toBeCloseTo(800, 8);
    expect(setupEvaluator().calc('=RATE(10,100,1000)')).toBe(err('#NUM!'));
  });

  it('adds up interest and principal over a run of payments', () => {
    expect(num('=CUMIPMT(0.09/12,30*12,125000,13,24,0)')).toBeCloseTo(-11135.23213, 5);
    expect(num('=CUMIPMT(0.09/12,30*12,125000,1,1,0)')).toBeCloseTo(-937.5, 8);
    expect(num('=CUMPRINC(0.09/12,30*12,125000,13,24,0)')).toBeCloseTo(-934.1071234, 6);
    expect(num('=CUMPRINC(0.09/12,30*12,125000,1,1,0)')).toBeCloseTo(-68.27827118, 6);
    expect(setupEvaluator().calc('=CUMIPMT(0.09/12,360,125000,13,24,2)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=CUMIPMT(0.09/12,360,125000,24,13,0)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=CUMPRINC(0,360,125000,1,1,0)')).toBe(err('#NUM!'));
  });
});

describe('cash flows', () => {
  it('discounts flows a period apart', () => {
    expect(num('=NPV(0.1,-10000,3000,4200,6800)')).toBeCloseTo(1188.443412, 5);
    const setup = setupEvaluator();
    [8000, 9200, 10000, 12000, 14500].forEach((v, i) => {
      setup.host.set(`B${String(i + 1)}`, v);
    });
    setup.host.set('B6', 'text');
    expect(num('=NPV(0.08,B1:B6)+-40000', setup)).toBeCloseTo(1922.061555, 5);
    expect(num('=NPV(0.08,B1:B5,-9000)+-40000', setup)).toBeCloseTo(-3749.465087, 5);
    expect(setup.calc('=NPV(-1,1)')).toBe(err('#DIV/0!'));
  });

  it('finds internal rates of return', () => {
    expect(num('=IRR({-70000,12000,15000,18000,21000})')).toBeCloseTo(-0.021244848, 8);
    expect(num('=IRR({-70000,12000,15000,18000,21000,26000})')).toBeCloseTo(0.086630948, 8);
    expect(num('=IRR({-70000,12000,15000},-0.1)')).toBeCloseTo(-0.443506941, 8);
    expect(setupEvaluator().calc('=IRR({1,2,3})')).toBe(err('#NUM!'));
    expect(num('=MIRR({-120000,39000,30000,21000,37000,46000},0.1,0.12)')).toBeCloseTo(0.126094, 6);
    expect(num('=MIRR({-120000,39000,30000,21000},0.1,0.12)')).toBeCloseTo(-0.048044655, 8);
    expect(setupEvaluator().calc('=MIRR({1,2,3},0.1,0.1)')).toBe(err('#DIV/0!'));
  });

  it('discounts dated flows', () => {
    const setup = setupEvaluator();
    const values = [-10000, 2750, 4250, 3250, 2750];
    const dates = [39448, 39508, 39751, 39859, 39904];
    values.forEach((v, i) => {
      setup.host.set(`B${String(i + 1)}`, v);
      setup.host.set(`C${String(i + 1)}`, dates[i] ?? 0);
    });
    expect(num('=XNPV(0.09,B1:B5,C1:C5)', setup)).toBeCloseTo(2086.647602, 5);
    expect(num('=XIRR(B1:B5,C1:C5)', setup)).toBeCloseTo(0.373362535, 8);
    expect(setup.calc('=XNPV(0.09,B1:B5,C1:C4)')).toBe(err('#NUM!'));
    expect(setup.calc('=XNPV(0.09,B1:B2,{39448,39000})')).toBe(err('#NUM!'));
    expect(setup.calc('=XIRR({1,2},{39448,39500})')).toBe(err('#NUM!'));
    expect(setup.calc('=XNPV(0.09,{1,"a"},{39448,39500})')).toBe(err('#VALUE!'));
  });

  it('grows a principal by a schedule of rates', () => {
    expect(num('=FVSCHEDULE(1,{0.09,0.11,0.1})')).toBeCloseTo(1.33089, 10);
  });
});

describe('rates and prices', () => {
  it('converts between nominal and effective rates', () => {
    expect(num('=EFFECT(0.0525,4)')).toBeCloseTo(0.053542667, 8);
    expect(num('=NOMINAL(0.053543,4)')).toBeCloseTo(0.05250032, 8);
    expect(setupEvaluator().calc('=EFFECT(0,4)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=NOMINAL(0.05,0.5)')).toBe(err('#NUM!'));
  });

  it('writes dollar prices as fractions and back', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DOLLARDE(1.02,16)')).toBe(1.125);
    expect(calc('=DOLLARDE(1.1,32)')).toBe(1.3125);
    expect(calc('=DOLLARFR(1.125,16)')).toBe(1.02);
    expect(calc('=DOLLARFR(1.125,32)')).toBe(1.04);
    expect(calc('=DOLLARDE(-1.02,16)')).toBe(-1.125);
    expect(calc('=DOLLARDE(1.02,0)')).toBe(err('#DIV/0!'));
    expect(calc('=DOLLARFR(1.02,-1)')).toBe(err('#NUM!'));
  });

  it('works out growth rates and durations', () => {
    expect(num('=RRI(96,10000,11000)')).toBeCloseTo(0.0009933, 7);
    expect(num('=PDURATION(2.5%,2000,2200)')).toBeCloseTo(3.859866163, 8);
    expect(num('=PDURATION(0.025/12,1000,1200)')).toBeCloseTo(87.60547642, 6);
    expect(setupEvaluator().calc('=PDURATION(0,1,2)')).toBe(err('#NUM!'));
    expect(setupEvaluator().calc('=RRI(0,1,2)')).toBe(err('#NUM!'));
  });

  it('lifts over arrays', () => {
    const { rows } = setupEvaluator();
    expect(rows('=PMT(0,{2,4},100)')).toEqual([[-50, -25]]);
  });
});
