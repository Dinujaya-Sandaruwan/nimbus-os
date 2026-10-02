import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './dynamicArrays';

const err = cellError;

/** Regions in A, sales reps in B and sales in C, rows 1 to 5. */
function sales() {
  const setup = setupEvaluator();
  const data: [string, string, number][] = [
    ['East', 'Tom', 3],
    ['West', 'Ann', 7],
    ['east', 'Bob', 5],
    ['North', 'Ann', 7],
    ['West', 'Cy', 1],
  ];
  data.forEach(([region, rep, amount], i) => {
    const row = String(i + 1);
    setup.host.set(`A${row}`, region);
    setup.host.set(`B${row}`, rep);
    setup.host.set(`C${row}`, amount);
  });
  return setup;
}

describe('FILTER', () => {
  it('keeps the rows or columns that pass', () => {
    const { calc, rows } = sales();
    expect(rows('=FILTER(B1:C5,A1:A5="east")')).toEqual([
      ['Tom', 3],
      ['Bob', 5],
    ]);
    expect(rows('=FILTER(A1:C5,(C1:C5>4)*(A1:A5="West"))')).toEqual([['West', 'Ann', 7]]);
    expect(rows('=FILTER({1,2,3;4,5,6},{1,0,1})')).toEqual([
      [1, 3],
      [4, 6],
    ]);
    expect(calc('=FILTER(A1:A5,C1:C5>10)')).toBe(err('#CALC!'));
    expect(calc('=FILTER(A1:A5,C1:C5>10,"None")')).toBe('None');
    expect(calc('=FILTER(A1:A5,C1:C4>1)')).toBe(err('#VALUE!'));
    expect(calc('=FILTER({1;2},{TRUE;#N/A})')).toBe(err('#N/A'));
    expect(calc('=FILTER({1;2},{"a";1})')).toBe(err('#VALUE!'));
  });
});

describe('SORT and SORTBY', () => {
  it('sorts by one or more keys, either way', () => {
    const { rows } = sales();
    expect(rows('=SORT(C1:C5)')).toEqual([[1], [3], [5], [7], [7]]);
    expect(rows('=SORT(B1:C5,2,-1)')).toEqual([
      ['Ann', 7],
      ['Ann', 7],
      ['Bob', 5],
      ['Tom', 3],
      ['Cy', 1],
    ]);
    expect(rows('=SORT(A1:B5,{1,2},{1,-1})')).toEqual([
      ['East', 'Tom'],
      ['east', 'Bob'],
      ['North', 'Ann'],
      ['West', 'Cy'],
      ['West', 'Ann'],
    ]);
    expect(rows('=SORT({3,1,2;"c","a","b"},1,1,TRUE)')).toEqual([
      [1, 2, 3],
      ['a', 'b', 'c'],
    ]);
  });

  it('orders types as Excel does, with blanks last', () => {
    const { host, rows } = setupEvaluator();
    ['b', 2, true, err('#N/A'), null, 1, 'a'].forEach((value, i) => {
      host.set(`A${String(i + 1)}`, value);
    });
    expect(rows('=SORT(A1:A7)')).toEqual([[1], [2], ['a'], ['b'], [true], [err('#N/A')], [0]]);
    expect(rows('=SORT(A1:A7,,-1)')).toEqual([[err('#N/A')], [true], ['b'], ['a'], [2], [1], [0]]);
  });

  it('rejects bad indexes and orders', () => {
    const { calc } = sales();
    expect(calc('=SORT(A1:C5,4)')).toBe(err('#VALUE!'));
    expect(calc('=SORT(A1:C5,1,2)')).toBe(err('#VALUE!'));
    expect(calc('=SORT(A1:C5,0)')).toBe(err('#VALUE!'));
  });

  it('sorts by other arrays', () => {
    const { calc, rows } = sales();
    expect(rows('=SORTBY(B1:B5,C1:C5,-1,A1:A5,1)')).toEqual([
      ['Ann'],
      ['Ann'],
      ['Bob'],
      ['Tom'],
      ['Cy'],
    ]);
    expect(rows('=SORTBY({"a","b","c"},{3,1,2})')).toEqual([['b', 'c', 'a']]);
    expect(calc('=SORTBY(B1:B5,C1:C4)')).toBe(err('#VALUE!'));
    expect(calc('=SORTBY(B1:B5,C1:C5,0)')).toBe(err('#VALUE!'));
  });
});

describe('UNIQUE and TRANSPOSE', () => {
  it('keeps distinct rows, ignoring case', () => {
    const { calc, rows } = sales();
    expect(rows('=UNIQUE(A1:A5)')).toEqual([['East'], ['West'], ['North']]);
    expect(calc('=UNIQUE(A1:A5,,TRUE)')).toBe('North');
    expect(rows('=UNIQUE(B2:C5)')).toEqual([
      ['Ann', 7],
      ['Bob', 5],
      ['Cy', 1],
    ]);
    expect(rows('=UNIQUE({1,1,2;1,1,3},TRUE)')).toEqual([
      [1, 2],
      [1, 3],
    ]);
    expect(rows('=UNIQUE({1;"1";1})')).toEqual([[1], ['1']]);
    expect(calc('=UNIQUE({1;1},,TRUE)')).toBe(err('#CALC!'));
  });

  it('turns rows into columns', () => {
    const { rows } = sales();
    expect(rows('=TRANSPOSE(A1:B2)')).toEqual([
      ['East', 'West'],
      ['Tom', 'Ann'],
    ]);
    expect(rows('=TRANSPOSE({1,2,3})')).toEqual([[1], [2], [3]]);
  });
});
