import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './convert';

const err = cellError;

describe('CONVERT', () => {
  const { calc } = setupEvaluator();

  it('matches Excel’s examples', () => {
    expect(calc('=CONVERT(1,"lbm","kg")')).toBeCloseTo(0.4535924, 7);
    expect(calc('=CONVERT(68,"F","C")')).toBeCloseTo(20, 12);
    expect(calc('=CONVERT(2.5,"ft","sec")')).toBe(err('#N/A'));
    expect(calc('=CONVERT(CONVERT(100,"ft","m"),"ft","m")')).toBeCloseTo(9.290304, 12);
    expect(calc('=CONVERT(6,"C","F")')).toBeCloseTo(42.8, 12);
    expect(calc('=CONVERT(6,"tsp","tbs")')).toBeCloseTo(2, 12);
    expect(calc('=CONVERT(6,"gal","l")')).toBeCloseTo(22.712470704, 9);
    expect(calc('=CONVERT(6,"mi","km")')).toBeCloseTo(9.656064, 12);
    expect(calc('=CONVERT(6,"km","mi")')).toBeCloseTo(3.728227153, 9);
    expect(calc('=CONVERT(6,"in","ft")')).toBeCloseTo(0.5, 12);
    expect(calc('=CONVERT(6,"cm","in")')).toBeCloseTo(2.362204724, 9);
  });

  it('knows units across every group', () => {
    expect(calc('=CONVERT(1,"m","ft")')).toBeCloseTo(3.28083989501312, 13);
    expect(calc('=CONVERT(1,"hr","mn")')).toBe(60);
    expect(calc('=CONVERT(1,"yr","day")')).toBe(365.25);
    expect(calc('=CONVERT(1,"atm","mmHg")')).toBeCloseTo(760, 10);
    expect(calc('=CONVERT(1,"atm","Pa")')).toBe(101325);
    expect(calc('=CONVERT(1,"lbf","N")')).toBeCloseTo(4.4482216152605, 12);
    expect(calc('=CONVERT(1,"BTU","J")')).toBeCloseTo(1055.05585262, 8);
    expect(calc('=CONVERT(1,"HP","W")')).toBeCloseTo(745.69987158227, 10);
    expect(calc('=CONVERT(1,"T","ga")')).toBeCloseTo(10000, 8);
    expect(calc('=CONVERT(1,"m^3","l")')).toBeCloseTo(1000, 10);
    expect(calc('=CONVERT(1,"ha","m2")')).toBe(10000);
    expect(calc('=CONVERT(1,"kn","m/h")')).toBeCloseTo(1852, 10);
    expect(calc('=CONVERT(60,"mph","m/s")')).toBeCloseTo(26.8224, 10);
    expect(calc('=CONVERT(1,"uk_ton","lbm")')).toBeCloseTo(2240, 9);
    expect(calc('=CONVERT(1,"ly","pc")')).toBeCloseTo(0.306601393788, 10);
  });

  it('converts temperatures', () => {
    expect(calc('=CONVERT(0,"C","K")')).toBeCloseTo(273.15, 12);
    expect(calc('=CONVERT(100,"cel","fah")')).toBeCloseTo(212, 12);
    expect(calc('=CONVERT(0,"K","Rank")')).toBeCloseTo(0, 12);
    expect(calc('=CONVERT(80,"Reau","C")')).toBeCloseTo(100, 12);
    expect(calc('=CONVERT(491.67,"Rank","C")')).toBeCloseTo(0, 12);
    expect(calc('=CONVERT(1000,"mK","K")')).toBeCloseTo(1, 12);
    expect(calc('=CONVERT(1,"kC","C")')).toBe(err('#N/A'));
  });

  it('takes metric and binary prefixes where Excel allows them', () => {
    expect(calc('=CONVERT(1,"km","m")')).toBe(1000);
    expect(calc('=CONVERT(1,"dam","m")')).toBe(10);
    expect(calc('=CONVERT(1,"um","m")')).toBeCloseTo(1e-6, 20);
    expect(calc('=CONVERT(1,"cm2","m2")')).toBeCloseTo(1e-4, 18);
    expect(calc('=CONVERT(1,"cm^3","ml")')).toBeCloseTo(1, 12);
    expect(calc('=CONVERT(1,"kft","m")')).toBe(err('#N/A'));
    expect(calc('=CONVERT(1,"byte","bit")')).toBe(8);
    expect(calc('=CONVERT(1,"kibyte","byte")')).toBe(1024);
    expect(calc('=CONVERT(1,"Mibyte","kibyte")')).toBe(1024);
    expect(calc('=CONVERT(1,"kbyte","bit")')).toBe(8000);
    expect(calc('=CONVERT(1,"kim","m")')).toBe(err('#N/A'));
  });

  it('is case-sensitive and checks its arguments', () => {
    expect(calc('=CONVERT(1,"M","ft")')).toBe(err('#N/A'));
    expect(calc('=CONVERT(1,"m","FT")')).toBe(err('#N/A'));
    expect(calc('=CONVERT("a","m","ft")')).toBe(err('#VALUE!'));
    expect(calc('=CONVERT(TRUE,"m","ft")')).toBe(err('#VALUE!'));
    expect(calc('=CONVERT(1,2,"ft")')).toBe(err('#N/A'));
  });
});
