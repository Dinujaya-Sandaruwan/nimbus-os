import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './lookup';
import './math';
import './xlookup';

const err = cellError;

/** Products in A1:A5 with prices in B and stock in C. */
function products() {
  const setup = setupEvaluator();
  const rows: [string, number, number][] = [
    ['Apple', 1.2, 30],
    ['Banana', 0.5, 12],
    ['Cherry', 3, 0],
    ['Banana', 0.6, 8],
    ['Date', 4.5, 22],
  ];
  rows.forEach(([name, price, stock], i) => {
    const row = String(i + 1);
    setup.host.set(`A${row}`, name);
    setup.host.set(`B${row}`, price);
    setup.host.set(`C${row}`, stock);
  });
  return setup;
}

describe('XLOOKUP', () => {
  it('finds exact matches and returns rows, columns or a fallback', () => {
    const { calc, rows } = products();
    expect(calc('=XLOOKUP("cherry",A1:A5,B1:B5)')).toBe(3);
    expect(rows('=XLOOKUP("Date",A1:A5,B1:C5)')).toEqual([[4.5, 22]]);
    expect(calc('=XLOOKUP("Fig",A1:A5,B1:B5)')).toBe(err('#N/A'));
    expect(calc('=XLOOKUP("Fig",A1:A5,B1:B5,"none")')).toBe('none');
    expect(calc('=XLOOKUP("Fig",A1:A5,B1:B5,)')).toBe(err('#N/A'));
    expect(calc('=XLOOKUP("Banana",A1:A5,B1:B5,,0,-1)')).toBe(0.6);
    expect(calc('=XLOOKUP("B*",A1:A5,B1:B5,,2)')).toBe(0.5);
    expect(calc('=XLOOKUP("B*",A1:A5,B1:B5)')).toBe(err('#N/A'));
    expect(calc('=XLOOKUP("Apple",A1:A5,B1:B4)')).toBe(err('#VALUE!'));
    expect(calc('=XLOOKUP("Apple",A1:B5,B1:B5)')).toBe(err('#VALUE!'));
    expect(calc('=XLOOKUP("Apple",A1:A5,B1:B5,,3)')).toBe(err('#VALUE!'));
    expect(calc('=XLOOKUP("Apple",A1:A5,B1:B5,,2,2)')).toBe(err('#VALUE!'));
    expect(calc('=XLOOKUP(2,{1,2,3},{"a","b","c"})')).toBe('b');
    expect(rows('=XLOOKUP(2,{1,2,3},{"a","b","c";"d","e","f"})')).toEqual([['b'], ['e']]);
  });

  it('returns a reference, so it can end a range', () => {
    const { calc } = products();
    expect(calc('=SUM(XLOOKUP("Banana",A1:A5,C1:C5):XLOOKUP("Date",A1:A5,C1:C5))')).toBe(42);
  });

  it('falls back on the next smaller or larger value, sorted or not', () => {
    const { host, calc } = setupEvaluator();
    // Excel's tax-bracket example: incomes in D, rates in E.
    [0, 9700, 39475, 84200, 160726, 204100, 510300].forEach((income, i) => {
      host.set(`D${String(i + 1)}`, income);
      host.set(`E${String(i + 1)}`, [0.1, 0.22, 0.24, 0.32, 0.35, 0.37, 0.37][i] ?? 0);
    });
    expect(calc('=XLOOKUP(46523,D1:D7,E1:E7,0,1,1)')).toBe(0.32);
    expect(calc('=XLOOKUP(46523,D1:D7,E1:E7,0,-1,1)')).toBe(0.24);
    expect(calc('=XLOOKUP(46523,D1:D7,E1:E7,0,-1,2)')).toBe(0.24);
    expect(calc('=XLOOKUP(46523,D1:D7,E1:E7,0,1,2)')).toBe(0.32);
    expect(calc('=XLOOKUP(9700,D1:D7,E1:E7,0,1,2)')).toBe(0.22);
    expect(calc('=XLOOKUP(600000,D1:D7,E1:E7,"high",1)')).toBe('high');
    expect(calc('=XLOOKUP(5,{9,2,7,4},{"a","b","c","d"},,1)')).toBe('c');
    expect(calc('=XLOOKUP(5,{9,2,7,4},{"a","b","c","d"},,-1)')).toBe('d');
    expect(calc('=XLOOKUP(5,{9,7,4,2},{"a","b","c","d"},,-1,-2)')).toBe('c');
    expect(calc('=XLOOKUP(5,{9,7,4,2},{"a","b","c","d"},,1,-2)')).toBe('b');
    expect(calc('=XLOOKUP(7,{9,7,4,2},{"a","b","c","d"},,0,-2)')).toBe('b');
  });

  it('spills over an array of lookup values', () => {
    const { rows } = products();
    expect(rows('=XLOOKUP({"Date";"Apple"},A1:A5,C1:C5)')).toEqual([[22], [30]]);
  });
});

describe('XMATCH', () => {
  it('gives positions with each mode', () => {
    const { calc } = products();
    expect(calc('=XMATCH("Banana",A1:A5)')).toBe(2);
    expect(calc('=XMATCH("Banana",A1:A5,0,-1)')).toBe(4);
    expect(calc('=XMATCH("?herry",A1:A5,2)')).toBe(3);
    expect(calc('=XMATCH(4,{5,10,15},1)')).toBe(1);
    expect(calc('=XMATCH(4,{5,10,15},-1)')).toBe(err('#N/A'));
    expect(calc('=XMATCH(12,{5,10,15},-1,2)')).toBe(2);
    expect(calc('=XMATCH("Fig",A:A)')).toBe(err('#N/A'));
  });
});
