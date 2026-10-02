import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './depreciation';

const err = cellError;
const calc = (formula: string) => setupEvaluator().calc(formula);

function num(formula: string): number {
  const result = calc(formula);
  if (typeof result !== 'number') throw new Error(`${formula} gave ${JSON.stringify(result)}`);
  return result;
}

describe('depreciation', () => {
  it('depreciates in a straight line and by the sum of years', () => {
    expect(calc('=SLN(30000,7500,10)')).toBe(2250);
    expect(calc('=SLN(30000,7500,0)')).toBe(err('#DIV/0!'));
    expect(num('=SYD(30000,7500,10,1)')).toBeCloseTo(4090.909091, 6);
    expect(num('=SYD(30000,7500,10,10)')).toBeCloseTo(409.0909091, 6);
    expect(calc('=SYD(30000,7500,10,11)')).toBe(err('#NUM!'));
  });

  it('depreciates by a fixed declining balance', () => {
    const expected = [186083.33, 259639.42, 176814.44, 120410.64, 81999.64, 55841.76, 15845.1];
    expected.forEach((value, i) => {
      expect(num(`=DB(1000000,100000,6,${String(i + 1)},7)`)).toBeCloseTo(value, 2);
    });
    expect(calc('=DB(1000000,100000,6,8,7)')).toBe(err('#NUM!'));
    expect(calc('=DB(1000000,100000,6,1,13)')).toBe(err('#NUM!'));
  });

  it('depreciates by a double declining balance', () => {
    expect(num('=DDB(2400,300,10*365,1)')).toBeCloseTo(1.31506849, 8);
    expect(num('=DDB(2400,300,10*12,1,2)')).toBeCloseTo(40, 10);
    expect(num('=DDB(2400,300,10,1,2)')).toBeCloseTo(480, 10);
    expect(num('=DDB(2400,300,10,2,1.5)')).toBeCloseTo(306, 10);
    expect(num('=DDB(2400,300,10,10)')).toBeCloseTo(22.1225472, 6);
    expect(calc('=DDB(2400,300,10,11)')).toBe(err('#NUM!'));
    expect(calc('=DDB(2400,3000,10,1)')).toBe(err('#NUM!'));
  });

  it('depreciates over any span, switching to straight line', () => {
    expect(num('=VDB(2400,300,10*365,0,1)')).toBeCloseTo(1.31506849, 8);
    expect(num('=VDB(2400,300,10*12,0,1)')).toBeCloseTo(40, 10);
    expect(num('=VDB(2400,300,10,0,1)')).toBeCloseTo(480, 10);
    expect(num('=VDB(2400,300,10*12,6,18)')).toBeCloseTo(396.3060533, 6);
    expect(num('=VDB(2400,300,10*12,6,18,1.5)')).toBeCloseTo(311.8089367, 6);
    expect(num('=VDB(2400,300,10,0,0.875,1.5)')).toBeCloseTo(315, 10);
    // The whole life adds up to cost less salvage.
    expect(num('=VDB(2400,300,10,0,10)')).toBeCloseTo(2100, 8);
    expect(num('=VDB(2400,300,10,0,10,2,TRUE)')).toBeCloseTo(2100, 8);
    expect(num('=VDB(2400,300,10,0.5,2.5,2,TRUE)')).toBeCloseTo(240 + 384 + 153.6, 8);
    expect(calc('=VDB(2400,300,10,5,4)')).toBe(err('#NUM!'));
    expect(calc('=VDB(2400,300,10,0,11)')).toBe(err('#NUM!'));
  });

  it('depreciates the French way', () => {
    expect(calc('=AMORLINC(2400,39679,39813,300,1,0.15,1)')).toBe(360);
    expect(num('=AMORLINC(2400,39679,39813,300,0,0.15,1)')).toBeCloseTo(131.8032787, 6);
    expect(calc('=AMORDEGRC(2400,39679,39813,300,1,0.15,1)')).toBe(776);
    expect(calc('=AMORDEGRC(2400,39679,39813,300,0,0.15,1)')).toBe(330);
    expect(calc('=AMORLINC(2400,39679,39813,300,1,0.15,2)')).toBe(err('#NUM!'));
    expect(calc('=AMORDEGRC(2400,39813,39679,300,1,0.15,1)')).toBe(err('#NUM!'));
    expect(calc('=AMORDEGRC(2400,39679,39813,300,1,0.4,1)')).toBe(err('#NUM!'));
  });
});
