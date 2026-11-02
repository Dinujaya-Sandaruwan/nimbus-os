import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

describe('NETWORKDAYS', () => {
  it('counts weekdays between two dates, less holidays', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 41235); // 22 November 2012
    host.set('B2', 41247); // 4 December 2012
    host.set('B3', 41295); // 21 January 2013
    expect(calc('=NETWORKDAYS(DATE(2012,10,1),DATE(2013,3,1))')).toBe(110);
    expect(calc('=NETWORKDAYS(DATE(2012,10,1),DATE(2013,3,1),B1)')).toBe(109);
    expect(calc('=NETWORKDAYS(DATE(2012,10,1),DATE(2013,3,1),B1:B4)')).toBe(107);
    expect(calc('=NETWORKDAYS(DATE(2012,10,1),DATE(2013,3,1),{41235,41235})')).toBe(109);
    expect(calc('=NETWORKDAYS(DATE(2013,3,1),DATE(2012,10,1))')).toBe(-110);
    expect(calc('=NETWORKDAYS(DATE(2012,10,6),DATE(2012,10,7))')).toBe(0);
    expect(calc('=NETWORKDAYS(DATE(2012,10,1),DATE(2012,10,1))')).toBe(1);
    expect(calc('=NETWORKDAYS(1,2,"x")')).toEqual(err('#VALUE!'));
    expect(calc('=NETWORKDAYS(1,2,-1)')).toEqual(err('#NUM!'));
    expect(calc('=NETWORKDAYS(1,2,#N/A)')).toEqual(err('#N/A'));
  });

  it('takes the weekend as a code or a mask in its .INTL form', () => {
    const { calc } = setupEvaluator();
    const jan = 'DATE(2006,1,1),DATE(2006,2,1)';
    expect(calc('=NETWORKDAYS.INTL(DATE(2006,1,1),DATE(2006,1,31))')).toBe(22);
    expect(calc('=NETWORKDAYS.INTL(DATE(2006,2,28),DATE(2006,1,31))')).toBe(-21);
    expect(calc(`=NETWORKDAYS.INTL(${jan},7,{38719,38733})`)).toBe(22);
    expect(calc(`=NETWORKDAYS.INTL(${jan},"0010001",{38719,38733})`)).toBe(20);
    expect(calc(`=NETWORKDAYS.INTL(${jan},11)`)).toBe(27);
    expect(calc(`=NETWORKDAYS.INTL(${jan},"0000000")`)).toBe(32);
    expect(calc(`=NETWORKDAYS.INTL(${jan},"1111111")`)).toBe(0);
    expect(calc(`=NETWORKDAYS.INTL(${jan},8)`)).toEqual(err('#NUM!'));
    expect(calc(`=NETWORKDAYS.INTL(${jan},"001")`)).toEqual(err('#VALUE!'));
  });
});

describe('WORKDAY', () => {
  it('steps over weekends and holidays', () => {
    const { calc } = setupEvaluator();
    expect(calc('=WORKDAY(DATE(2008,10,1),151)')).toBe(39933);
    expect(calc('=WORKDAY(DATE(2008,10,1),151,{39778,39786,39834})')).toBe(39938);
    expect(calc('=WORKDAY(39933,-151)')).toBe(calc('=DATE(2008,10,1)'));
    expect(calc('=WORKDAY(DATE(2012,10,6),0)')).toBe(calc('=DATE(2012,10,6)'));
    expect(calc('=WORKDAY(DATE(2012,10,5),1)')).toBe(calc('=DATE(2012,10,8)'));
    expect(calc('=WORKDAY(2,-5)')).toEqual(err('#NUM!'));
  });

  it('takes the weekend as a code or a mask in its .INTL form', () => {
    const { calc } = setupEvaluator();
    expect(calc('=WORKDAY.INTL(DATE(2012,1,1),30,0)')).toEqual(err('#NUM!'));
    expect(calc('=WORKDAY.INTL(DATE(2012,1,1),90,11)')).toBe(41013);
    expect(calc('=WORKDAY.INTL(DATE(2012,1,1),30,17)')).toBe(40944);
    expect(calc('=WORKDAY.INTL(DATE(2012,1,1),5,"0000011")')).toBe(
      calc('=WORKDAY(DATE(2012,1,1),5)'),
    );
    expect(calc('=WORKDAY.INTL(DATE(2012,1,1),5,"1111111")')).toEqual(err('#VALUE!'));
  });
});

describe('YEARFRAC', () => {
  it('measures a span in years on each day-count basis', () => {
    const { calc } = setupEvaluator();
    const span = 'DATE(2012,1,1),DATE(2012,7,30)';
    expect(calc(`=YEARFRAC(${span})`)).toBeCloseTo(0.58055556, 8);
    expect(calc(`=YEARFRAC(${span},1)`)).toBeCloseTo(0.57650273, 8);
    expect(calc(`=YEARFRAC(${span},2)`)).toBeCloseTo(211 / 360, 12);
    expect(calc(`=YEARFRAC(${span},3)`)).toBeCloseTo(0.57808219, 8);
    expect(calc(`=YEARFRAC(${span},4)`)).toBeCloseTo(0.58055556, 8);
    expect(calc('=YEARFRAC(DATE(2012,7,30),DATE(2012,1,1))')).toBeCloseTo(0.58055556, 8);
    expect(calc(`=YEARFRAC(${span},5)`)).toEqual(err('#NUM!'));
  });

  it('follows Excel at month ends and over several years', () => {
    const { calc } = setupEvaluator();
    expect(calc('=YEARFRAC(DATE(2011,2,28),DATE(2012,2,29))')).toBe(1);
    expect(calc('=YEARFRAC(DATE(2011,1,31),DATE(2011,3,31))')).toBeCloseTo(60 / 360, 12);
    expect(calc('=YEARFRAC(DATE(2011,1,30),DATE(2011,3,31),4)')).toBeCloseTo(60 / 360, 12);
    expect(calc('=YEARFRAC(DATE(2011,6,1),DATE(2012,3,1),1)')).toBeCloseTo(274 / 366, 12);
    expect(calc('=YEARFRAC(DATE(2011,1,1),DATE(2011,12,31),1)')).toBeCloseTo(364 / 365, 12);
    expect(calc('=YEARFRAC(DATE(2000,1,1),DATE(2002,6,30),1)')).toBeCloseTo(911 / (1096 / 3), 12);
  });
});
