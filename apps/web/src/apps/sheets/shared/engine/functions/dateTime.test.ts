import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

describe('DATE and TIME', () => {
  it('build serial numbers, rolling months and days over', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DATE(2008,1,1)')).toBe(39448);
    expect(calc('=DATE(108,1,2)')).toBe(39449);
    expect(calc('=DATE(2008,14,2)')).toBe(39846);
    expect(calc('=DATE(2008,1,-15)')).toBe(39432);
    expect(calc('=DATE(1900,1,1)')).toBe(1);
    expect(calc('=DATE(1900,2,29)')).toBe(60);
    expect(calc('=DATE(1900,3,1)')).toBe(61);
    expect(calc('=DATE(2008.9,1.5,1.9)')).toBe(39448);
    expect(calc('=DATE(-1,1,1)')).toEqual(err('#NUM!'));
    expect(calc('=DATE(10000,1,1)')).toEqual(err('#NUM!'));
    expect(calc('=DATE("x",1,1)')).toEqual(err('#VALUE!'));
  });

  it('count from 1904 in the 1904 date system', () => {
    const { calc, host } = setupEvaluator();
    host.date1904 = true;
    expect(calc('=DATE(1904,1,1)')).toBe(0);
    expect(calc('=DATE(2008,1,1)')).toBe(39448 - 1462);
    expect(calc('=YEAR(0)')).toBe(1904);
    expect(calc('=WEEKDAY(0)')).toBe(6);
    expect(calc('=DATEVALUE("22-Aug-2008")')).toBe(39682 - 1462);
  });

  it('build fractions of a day', () => {
    const { calc } = setupEvaluator();
    expect(calc('=TIME(12,0,0)')).toBe(0.5);
    expect(calc('=TIME(16,48,10)')).toBeCloseTo(0.700115740740741, 12);
    expect(calc('=TIME(27,0,0)')).toBe(0.125);
    expect(calc('=TIME(0,750,0)')).toBeCloseTo(0.520833333333333, 12);
    expect(calc('=TIME(0,-1,0)')).toEqual(err('#NUM!'));
    expect(calc('=TIME(32768,0,0)')).toEqual(err('#NUM!'));
  });
});

describe('parts of dates and times', () => {
  it('take dates apart, including Excel’s 29 February 1900 and day 0', () => {
    const { calc } = setupEvaluator();
    expect(calc('=YEAR(39448)')).toBe(2008);
    expect(calc('=MONTH("15-Apr-2011")')).toBe(4);
    expect(calc('=DAY(60)')).toBe(29);
    expect(calc('=MONTH(60)')).toBe(2);
    expect(calc('=YEAR(0)')).toBe(1900);
    expect(calc('=MONTH(0)')).toBe(1);
    expect(calc('=DAY(0)')).toBe(0);
    expect(calc('=YEAR(2958465)')).toBe(9999);
    expect(calc('=DAY(39448.99)')).toBe(1);
    expect(calc('=YEAR(-1)')).toEqual(err('#NUM!'));
    expect(calc('=YEAR(2958466)')).toEqual(err('#NUM!'));
    expect(calc('=YEAR("abc")')).toEqual(err('#VALUE!'));
  });

  it('take times apart, to the nearest second', () => {
    const { calc } = setupEvaluator();
    expect(calc('=HOUR(0.75)')).toBe(18);
    expect(calc('=HOUR(0.7843)')).toBe(18);
    expect(calc('=HOUR(29747.7)')).toBe(16);
    expect(calc('=MINUTE("12:45:00 PM")')).toBe(45);
    expect(calc('=SECOND("4:48:18 PM")')).toBe(18);
    expect(calc('=SECOND(TIME(1,2,3))')).toBe(3);
    expect(calc('=MINUTE(TIME(1,2,3))')).toBe(2);
    expect(calc('=HOUR(TIME(23,59,59)+0.6/86400)')).toBe(0);
    expect(calc('=HOUR(-1)')).toEqual(err('#NUM!'));
  });

  it('give the weekday in each numbering', () => {
    const { calc } = setupEvaluator();
    // 14 February 2008 was a Thursday.
    expect(calc('=WEEKDAY(39492)')).toBe(5);
    expect(calc('=WEEKDAY(39492,2)')).toBe(4);
    expect(calc('=WEEKDAY(39492,3)')).toBe(3);
    expect(calc('=WEEKDAY(39492,11)')).toBe(4);
    expect(calc('=WEEKDAY(39492,12)')).toBe(3);
    expect(calc('=WEEKDAY(39492,16)')).toBe(6);
    expect(calc('=WEEKDAY(39492,17)')).toBe(5);
    expect(calc('=WEEKDAY(1)')).toBe(1);
    expect(calc('=WEEKDAY(39492,4)')).toEqual(err('#NUM!'));
  });

  it('number weeks from a chosen weekday, or by ISO 8601', () => {
    const { calc } = setupEvaluator();
    expect(calc('=WEEKNUM(DATE(2012,3,9))')).toBe(10);
    expect(calc('=WEEKNUM(DATE(2012,3,9),2)')).toBe(11);
    expect(calc('=WEEKNUM(DATE(2012,1,1),2)')).toBe(1);
    expect(calc('=WEEKNUM(DATE(2012,1,2),2)')).toBe(2);
    expect(calc('=WEEKNUM(DATE(2012,1,7),17)')).toBe(1);
    expect(calc('=WEEKNUM(DATE(2012,1,8),17)')).toBe(2);
    expect(calc('=WEEKNUM(DATE(2021,1,1),21)')).toBe(53);
    expect(calc('=WEEKNUM(0)')).toBe(0);
    expect(calc('=WEEKNUM(DATE(2012,3,9),3)')).toEqual(err('#NUM!'));
    expect(calc('=ISOWEEKNUM(DATE(2012,3,9))')).toBe(10);
    expect(calc('=ISOWEEKNUM(DATE(2021,1,1))')).toBe(53);
    expect(calc('=ISOWEEKNUM(DATE(2018,12,31))')).toBe(1);
    expect(calc('=ISOWEEKNUM(1)')).toBe(52);
  });
});

describe('date arithmetic', () => {
  it('moves by months, keeping the day or going to the month’s end', () => {
    const { calc } = setupEvaluator();
    expect(calc('=EDATE(DATE(2011,1,15),1)')).toBe(calc('=DATE(2011,2,15)'));
    expect(calc('=EDATE(DATE(2011,1,15),-1)')).toBe(calc('=DATE(2010,12,15)'));
    expect(calc('=EDATE(DATE(2011,1,31),1)')).toBe(calc('=DATE(2011,2,28)'));
    expect(calc('=EDATE(DATE(2011,1,15),1.9)')).toBe(calc('=DATE(2011,2,15)'));
    expect(calc('=EDATE(DATE(2011,3,31),-25)')).toBe(calc('=DATE(2009,2,28)'));
    expect(calc('=EOMONTH(DATE(2011,1,1),1)')).toBe(40602);
    expect(calc('=EOMONTH(DATE(2011,1,1),-3)')).toBe(40482);
    expect(calc('=EOMONTH(DATE(2012,1,15),1)')).toBe(calc('=DATE(2012,2,29)'));
    expect(calc('=EDATE(1,-1)')).toEqual(err('#NUM!'));
    expect(calc('=EOMONTH(-1,1)')).toEqual(err('#NUM!'));
  });

  it('counts DATEDIF units, with Excel’s "md" quirk', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DATEDIF(DATE(2001,1,1),DATE(2003,1,1),"Y")')).toBe(2);
    expect(calc('=DATEDIF(DATE(2001,6,1),DATE(2002,8,15),"D")')).toBe(440);
    expect(calc('=DATEDIF(DATE(2001,6,1),DATE(2002,8,15),"YD")')).toBe(75);
    expect(calc('=DATEDIF(DATE(2001,6,1),DATE(2002,8,15),"m")')).toBe(14);
    expect(calc('=DATEDIF(DATE(2001,6,1),DATE(2002,8,15),"ym")')).toBe(2);
    expect(calc('=DATEDIF(DATE(2001,6,1),DATE(2002,8,15),"md")')).toBe(14);
    expect(calc('=DATEDIF(DATE(2001,6,20),DATE(2002,8,15),"m")')).toBe(13);
    expect(calc('=DATEDIF(DATE(2001,6,20),DATE(2002,6,10),"yd")')).toBe(355);
    expect(calc('=DATEDIF(DATE(2011,1,31),DATE(2011,3,1),"MD")')).toBe(-2);
    expect(calc('=DATEDIF(DATE(2003,1,1),DATE(2001,1,1),"Y")')).toEqual(err('#NUM!'));
    expect(calc('=DATEDIF(1,2,"W")')).toEqual(err('#NUM!'));
  });

  it('counts days, and days in 360-day years', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DAYS(DATE(2021,3,15),DATE(2021,2,1))')).toBe(42);
    expect(calc('=DAYS(DATE(2021,2,1),DATE(2021,3,15))')).toBe(-42);
    expect(calc('=DAYS(10.9,1.1)')).toBe(9);
    expect(calc('=DAYS(-1,1)')).toEqual(err('#NUM!'));
    expect(calc('=DAYS360(DATE(2011,1,30),DATE(2011,12,31))')).toBe(330);
    expect(calc('=DAYS360(DATE(2011,1,1),DATE(2011,1,31))')).toBe(30);
    expect(calc('=DAYS360(DATE(2011,1,1),DATE(2011,1,31),TRUE)')).toBe(29);
    expect(calc('=DAYS360(DATE(2011,2,28),DATE(2011,3,31))')).toBe(30);
    expect(calc('=DAYS360(DATE(2011,2,28),DATE(2011,3,31),TRUE)')).toBe(32);
    expect(calc('=DAYS360(DATE(2011,12,31),DATE(2011,1,30))')).toBe(-330);
  });
});

describe('DATEVALUE and TIMEVALUE', () => {
  it('read dates and times typed as text', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DATEVALUE("22-Aug-2008")')).toBe(39682);
    expect(calc('=DATEVALUE("2008-08-22")')).toBe(39682);
    expect(calc('=DATEVALUE("22-Aug-2008 6:35 AM")')).toBe(39682);
    expect(calc('=TIMEVALUE("2:24 AM")')).toBeCloseTo(0.1, 12);
    expect(calc('=TIMEVALUE("22-Aug-2011 6:35 AM")')).toBeCloseTo(0.274305555555556, 12);
    expect(calc('=TIMEVALUE("22-Aug-2011")')).toBe(0);
  });

  it('give #VALUE! for anything but date text', () => {
    const { calc } = setupEvaluator();
    expect(calc('=DATEVALUE("hello")')).toEqual(err('#VALUE!'));
    expect(calc('=DATEVALUE(39682)')).toEqual(err('#VALUE!'));
    expect(calc('=TIMEVALUE(0.5)')).toEqual(err('#VALUE!'));
    expect(calc('=TIMEVALUE("hello")')).toEqual(err('#VALUE!'));
  });
});
