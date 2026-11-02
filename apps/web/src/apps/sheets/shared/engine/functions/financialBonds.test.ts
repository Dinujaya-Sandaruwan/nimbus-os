import { describe, expect, it } from 'vitest';

import { dateToSerial } from '../../format/dates';
import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './financialBonds';

const err = cellError;

/** A date's serial number, to write into formulas. */
function d(year: number, month: number, day: number): string {
  return String(dateToSerial(year, month, day));
}

function num(formula: string): number {
  const result = setupEvaluator().calc(formula);
  if (typeof result !== 'number') throw new Error(`${formula} gave ${JSON.stringify(result)}`);
  return result;
}

const calc = (formula: string) => setupEvaluator().calc(formula);

describe('coupon dates and days', () => {
  const args = `${d(2011, 1, 25)},${d(2011, 11, 15)},2,1`;

  it('counts the days around settlement', () => {
    expect(calc(`=COUPDAYBS(${args})`)).toBe(71);
    expect(calc(`=COUPDAYS(${args})`)).toBe(181);
    expect(calc(`=COUPDAYSNC(${args})`)).toBe(110);
    expect(calc(`=COUPNUM(${args})`)).toBe(2);
    expect(calc(`=COUPNCD(${args})`)).toBe(dateToSerial(2011, 5, 15));
    expect(calc(`=COUPPCD(${args})`)).toBe(dateToSerial(2010, 11, 15));
  });

  it('uses 30-day months for bases 0 and 4', () => {
    const base0 = `${d(2011, 1, 25)},${d(2011, 11, 15)},2,0`;
    expect(calc(`=COUPDAYS(${base0})`)).toBe(180);
    expect(calc(`=COUPDAYBS(${base0})`)).toBe(70);
    expect(calc(`=COUPDAYSNC(${base0})`)).toBe(110);
    expect(calc(`=COUPDAYS(${d(2011, 1, 25)},${d(2011, 11, 15)},4,3)`)).toBe(91.25);
  });

  it('keeps coupons on the last day of the month when maturity is', () => {
    const args30 = `${d(2011, 1, 25)},${d(2011, 6, 30)},2,1`;
    expect(calc(`=COUPPCD(${args30})`)).toBe(dateToSerial(2010, 12, 31));
    expect(calc(`=COUPNCD(${args30})`)).toBe(dateToSerial(2011, 6, 30));
  });

  it('rejects bad terms', () => {
    expect(calc(`=COUPNUM(${d(2011, 11, 15)},${d(2011, 1, 25)},2,1)`)).toBe(err('#NUM!'));
    expect(calc(`=COUPNUM(${d(2011, 1, 25)},${d(2011, 11, 15)},3,1)`)).toBe(err('#NUM!'));
    expect(calc(`=COUPNUM(${d(2011, 1, 25)},${d(2011, 11, 15)},2,5)`)).toBe(err('#NUM!'));
    expect(calc(`=COUPNUM(-1,${d(2011, 11, 15)},2,1)`)).toBe(err('#NUM!'));
    expect(calc(`=COUPNUM("x",${d(2011, 11, 15)},2,1)`)).toBe(err('#VALUE!'));
  });
});

describe('coupon bonds', () => {
  it('prices a bond and finds its yield', () => {
    expect(num(`=PRICE(${d(2008, 2, 15)},${d(2017, 11, 15)},0.0575,0.065,100,2,0)`)).toBeCloseTo(
      94.63436162,
      7,
    );
    expect(num(`=YIELD(${d(2008, 2, 15)},${d(2016, 11, 15)},0.0575,95.04287,100,2,0)`)).toBeCloseTo(
      0.065,
      6,
    );
    const price = num(`=PRICE(${d(2010, 1, 10)},${d(2010, 6, 15)},0.05,0.04,100,2,1)`);
    expect(
      num(`=YIELD(${d(2010, 1, 10)},${d(2010, 6, 15)},0.05,${String(price)},100,2,1)`),
    ).toBeCloseTo(0.04, 3);
    expect(calc(`=PRICE(${d(2008, 2, 15)},${d(2017, 11, 15)},-1,0.065,100,2,0)`)).toBe(
      err('#NUM!'),
    );
  });

  it('works out duration', () => {
    expect(num(`=DURATION(${d(2018, 7, 1)},${d(2048, 1, 1)},0.08,0.09,2,1)`)).toBeCloseTo(
      10.9191453,
      6,
    );
    expect(num(`=MDURATION(${d(2008, 1, 1)},${d(2016, 1, 1)},0.08,0.09,2,1)`)).toBeCloseTo(
      5.73566981,
      6,
    );
  });

  it('accrues interest', () => {
    expect(
      num(`=ACCRINT(${d(2008, 3, 1)},${d(2008, 8, 31)},${d(2008, 5, 1)},0.1,1000,2,0)`),
    ).toBeCloseTo(16.66666667, 7);
    expect(
      num(`=ACCRINT(${d(2008, 3, 5)},${d(2008, 8, 31)},${d(2008, 5, 1)},0.1,1000,2,0,FALSE)`),
    ).toBeCloseTo(15.55555556, 7);
    expect(
      num(`=ACCRINT(${d(2008, 4, 5)},${d(2008, 8, 31)},${d(2008, 5, 1)},0.1,1000,2,0,TRUE)`),
    ).toBeCloseTo(7.2222222, 6);
    // Past the first interest date: from issue, or from the last coupon.
    expect(
      num(`=ACCRINT(${d(2008, 3, 1)},${d(2008, 8, 31)},${d(2008, 10, 1)},0.1,1000,2,3,TRUE)`),
    ).toBeCloseTo(58.63013699, 7);
    expect(
      num(`=ACCRINT(${d(2008, 3, 1)},${d(2008, 8, 31)},${d(2008, 10, 1)},0.1,1000,2,3,FALSE)`),
    ).toBeCloseTo(8.49315068, 7);
    expect(num(`=ACCRINTM(${d(2008, 4, 1)},${d(2008, 6, 15)},0.1,1000,3)`)).toBeCloseTo(
      20.54794521,
      7,
    );
    expect(calc(`=ACCRINTM(${d(2008, 6, 15)},${d(2008, 4, 1)},0.1,1000,3)`)).toBe(err('#NUM!'));
    expect(calc(`=ACCRINTM(${d(2008, 4, 1)},${d(2008, 6, 15)},0,1000,3)`)).toBe(err('#NUM!'));
  });
});

describe('discounted securities', () => {
  it('works out discount rates, prices and yields', () => {
    expect(num(`=DISC(${d(2018, 7, 1)},${d(2048, 1, 1)},97.975,100,1)`)).toBeCloseTo(0.000686, 6);
    expect(num(`=INTRATE(${d(2008, 2, 15)},${d(2008, 5, 15)},1000000,1014420,2)`)).toBeCloseTo(
      0.05768,
      5,
    );
    expect(num(`=RECEIVED(${d(2008, 2, 15)},${d(2008, 5, 15)},1000000,0.0575,2)`)).toBeCloseTo(
      1014584.654,
      3,
    );
    expect(num(`=PRICEDISC(${d(2008, 2, 16)},${d(2008, 3, 1)},0.0525,100,2)`)).toBeCloseTo(
      99.79583333,
      7,
    );
    expect(num(`=YIELDDISC(${d(2008, 2, 16)},${d(2008, 3, 1)},99.795,100,2)`)).toBeCloseTo(
      0.052823,
      6,
    );
    expect(
      num(`=PRICEMAT(${d(2008, 2, 15)},${d(2008, 4, 13)},${d(2007, 11, 11)},0.061,0.061,0)`),
    ).toBeCloseTo(99.98449888, 7);
    expect(
      num(`=YIELDMAT(${d(2008, 3, 15)},${d(2008, 11, 3)},${d(2007, 11, 8)},0.0625,100.0123,0)`),
    ).toBeCloseTo(0.060954334, 8);
    expect(calc(`=DISC(${d(2018, 7, 1)},${d(2048, 1, 1)},0,100,1)`)).toBe(err('#NUM!'));
  });

  it('prices Treasury bills', () => {
    expect(num(`=TBILLPRICE(${d(2008, 3, 31)},${d(2008, 6, 1)},0.09)`)).toBeCloseTo(98.45, 8);
    expect(num(`=TBILLYIELD(${d(2008, 3, 31)},${d(2008, 6, 1)},98.45)`)).toBeCloseTo(0.091417, 6);
    expect(num(`=TBILLEQ(${d(2008, 3, 31)},${d(2008, 6, 1)},0.0914)`)).toBeCloseTo(0.094151494, 8);
    expect(calc(`=TBILLPRICE(${d(2008, 3, 31)},${d(2009, 6, 1)},0.09)`)).toBe(err('#NUM!'));
    expect(calc(`=TBILLEQ(${d(2008, 3, 31)},${d(2008, 6, 1)},0)`)).toBe(err('#NUM!'));
  });
});
