import { describe, expect, it } from 'vitest';

import type { CellValue } from '../../model/values';
import { cellError } from '../../model/values';
import { setupEngine } from '../engineTestUtils';
import { setupEvaluator } from '../testHost';

import './database';
import './math';

const err = cellError;

/**
 * Excel's own example: the orchard in A1:E7, and criteria in G1:L3 for
 * apples taller than 10 and shorter than 16, or any pear.
 */
function orchard() {
  const setup = setupEvaluator();
  const rows: CellValue[][] = [
    ['Tree', 'Height', 'Age', 'Yield', 'Profit'],
    ['Apple', 18, 20, 14, 105],
    ['Pear', 12, 12, 10, 96],
    ['Cherry', 13, 14, 9, 105],
    ['Apple', 14, 15, 10, 75],
    ['Pear', 9, 8, 8, 76.8],
    ['Apple', 8, 9, 6, 45],
  ];
  const criteria: CellValue[][] = [
    ['Tree', 'Height', 'Age', 'Yield', 'Profit', 'Height'],
    ['=Apple', '>10', null, null, null, '<16'],
    ['=Pear'],
  ];
  const put = (grid: CellValue[][], left: number) => {
    grid.forEach((row, r) => {
      row.forEach((value, c) => {
        if (value !== null)
          setup.host.set(`${String.fromCharCode(65 + left + c)}${String(r + 1)}`, value);
      });
    });
  };
  put(rows, 0);
  put(criteria, 6);
  return setup;
}

describe('the database functions', () => {
  it("give Excel's results for its orchard example", () => {
    const { calc } = orchard();
    expect(calc('=DCOUNT(A1:E7,"Age",G1:L2)')).toBe(1);
    expect(calc('=DCOUNTA(A1:E7,"Profit",G1:L2)')).toBe(1);
    expect(calc('=DMAX(A1:E7,"Profit",G1:G3)')).toBe(105);
    expect(calc('=DMIN(A1:E7,"Profit",G1:H2)')).toBe(75);
    expect(calc('=DSUM(A1:E7,"Profit",G1:G2)')).toBe(225);
    expect(calc('=DSUM(A1:E7,"Profit",G1:L2)')).toBe(75);
    expect(calc('=DPRODUCT(A1:E7,"Yield",G1:L3)')).toBe(800);
    expect(calc('=DAVERAGE(A1:E7,"Yield",G1:H2)')).toBe(12);
    expect(calc('=DAVERAGE(A1:E7,3,A1:E7)')).toBe(13);
    expect(calc('=DSTDEV(A1:E7,"Yield",G1:G3)')).toBeCloseTo(2.966479, 6);
    expect(calc('=DSTDEVP(A1:E7,"Yield",G1:G3)')).toBeCloseTo(2.6533, 6);
    expect(calc('=DVAR(A1:E7,"Yield",G1:G3)')).toBeCloseTo(8.8, 10);
    expect(calc('=DVARP(A1:E7,"Yield",G1:G3)')).toBeCloseTo(7.04, 10);
    expect(calc('=DGET(A1:E7,"Yield",G1:G3)')).toBe(err('#NUM!'));
  });

  it('match text from its start, with operators and wildcards', () => {
    const { host, calc } = orchard();
    host.set('N1', 'tree');
    host.set('N2', 'p');
    expect(calc('=DCOUNTA(A1:E7,"Tree",N1:N2)')).toBe(2);
    host.set('N2', '=p');
    expect(calc('=DCOUNTA(A1:E7,"Tree",N1:N2)')).toBe(0);
    host.set('N2', '=?ear');
    expect(calc('=DCOUNTA(A1:E7,"Tree",N1:N2)')).toBe(2);
    host.set('N2', '<>Apple');
    expect(calc('=DCOUNTA(A1:E7,"Tree",N1:N2)')).toBe(3);
    host.set('N1', 'Age');
    host.set('N2', 12);
    expect(calc('=DGET(A1:E7,"Tree",N1:N2)')).toBe('Pear');
    host.set('N2', '>=14');
    expect(calc('=DCOUNT(A1:E7,,N1:N2)')).toBe(3);
  });

  it('let a blank criteria row through every record', () => {
    const { calc } = orchard();
    expect(calc('=DCOUNT(A1:E7,,G1:G4)')).toBe(6);
    expect(calc('=DCOUNTA(A1:E7,,K1:K2)')).toBe(6);
  });

  it('reject bad fields and criteria', () => {
    const { host, calc } = orchard();
    host.set('N1', 'Tree');
    host.set('N2', '=Plum');
    expect(calc('=DSUM(A1:E7,"Nope",G1:G2)')).toBe(err('#VALUE!'));
    expect(calc('=DSUM(A1:E7,0,G1:G2)')).toBe(err('#VALUE!'));
    expect(calc('=DSUM(A1:E7,6,G1:G2)')).toBe(err('#VALUE!'));
    expect(calc('=DSUM(A1:E7,,G1:G2)')).toBe(err('#VALUE!'));
    expect(calc('=DSUM(A1:E7,"Profit",G1:L1)')).toBe(err('#VALUE!'));
    expect(calc('=DSUM(A1:E7,#N/A,G1:G2)')).toBe(err('#N/A'));
    expect(calc('=DAVERAGE(A1:E7,"Profit",N1:N2)')).toBe(err('#DIV/0!'));
    expect(calc('=DGET(A1:E7,"Profit",N1:N2)')).toBe(err('#VALUE!'));
    expect(calc('=DMAX(A1:E7,"Profit",N1:N2)')).toBe(0);
  });
});

describe('computed criteria', () => {
  it("run a criteria cell's formula against each record", () => {
    const { set, get } = setupEngine();
    set('A1', 'Item');
    set('B1', 'Sales');
    [10, 30, 50, 20].forEach((sales, i) => {
      set(`A${String(i + 2)}`, `Item ${String(i + 1)}`);
      set(`B${String(i + 2)}`, sales);
    });
    set('D1', 'Above average');
    set('D2', '=B2>AVERAGE($B$2:$B$5)');
    set('F1', '=DSUM(A1:B5,"Sales",D1:D2)');
    set('F2', '=DCOUNT(A1:B5,,D1:D2)');
    expect(get('F1')).toBe(80);
    expect(get('F2')).toBe(2);
    set('B2', 100);
    expect(get('F1')).toBe(100);
  });
});
