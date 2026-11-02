import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './reshape';

const err = cellError;
const NA = err('#N/A');

/** 1 to 12 in A1:C4, row by row. */
function grid() {
  const setup = setupEvaluator();
  for (let i = 0; i < 12; i++)
    setup.host.set(`${'ABC'.charAt(i % 3)}${String(Math.floor(i / 3) + 1)}`, i + 1);
  return setup;
}

describe('VSTACK and HSTACK', () => {
  it('stacks arrays, padding short ones with #N/A', () => {
    const { rows } = grid();
    expect(rows('=VSTACK(A1:C1,{"a","b"})')).toEqual([
      [1, 2, 3],
      ['a', 'b', NA],
    ]);
    expect(rows('=HSTACK(A1:A2,{7;8;9})')).toEqual([
      [1, 7],
      [4, 8],
      [NA, 9],
    ]);
    expect(rows('=VSTACK(5,"x",#DIV/0!)')).toEqual([[5], ['x'], [err('#DIV/0!')]]);
  });
});

describe('TAKE and DROP', () => {
  it('keeps or drops rows and columns from either end', () => {
    const { calc, rows } = grid();
    expect(rows('=TAKE(A1:C4,2)')).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(rows('=TAKE(A1:C4,-1,-2)')).toEqual([[11, 12]]);
    expect(rows('=TAKE(A1:C4,,1)')).toEqual([[1], [4], [7], [10]]);
    expect(rows('=TAKE(A1:C2,10)')).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(calc('=TAKE(A1:C4,0)')).toBe(err('#CALC!'));
    expect(rows('=DROP(A1:C4,3)')).toEqual([[10, 11, 12]]);
    expect(rows('=DROP(A1:C4,-3,1)')).toEqual([[2, 3]]);
    expect(rows('=DROP(A1:C2,0)')).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(calc('=DROP(A1:C4,4)')).toBe(err('#CALC!'));
    expect(calc('=TAKE(A1:C4,"x")')).toBe(err('#VALUE!'));
  });
});

describe('CHOOSEROWS and CHOOSECOLS', () => {
  it('picks rows and columns, counting back with negatives', () => {
    const { calc, rows } = grid();
    expect(rows('=CHOOSEROWS(A1:C4,1,-1)')).toEqual([
      [1, 2, 3],
      [10, 11, 12],
    ]);
    expect(rows('=CHOOSEROWS(A1:C4,{2,2})')).toEqual([
      [4, 5, 6],
      [4, 5, 6],
    ]);
    expect(rows('=CHOOSECOLS(A1:C2,3,1)')).toEqual([
      [3, 1],
      [6, 4],
    ]);
    expect(calc('=CHOOSEROWS(A1:C4,0)')).toBe(err('#VALUE!'));
    expect(calc('=CHOOSECOLS(A1:C4,4)')).toBe(err('#VALUE!'));
  });
});

describe('TOCOL and TOROW', () => {
  it('flattens by row or column, skipping blanks or errors', () => {
    const { host, calc, rows } = setupEvaluator();
    host.set('A1', 1);
    host.set('B1', 2);
    host.set('A2', err('#N/A'));
    expect(rows('=TOCOL(A1:B2)')).toEqual([[1], [2], [NA], [0]]);
    expect(rows('=TOCOL(A1:B2,1)')).toEqual([[1], [2], [NA]]);
    expect(rows('=TOROW(A1:B2,3,TRUE)')).toEqual([[1, 2]]);
    expect(rows('=TOROW({1,2;3,4},0,TRUE)')).toEqual([[1, 3, 2, 4]]);
    expect(calc('=TOCOL(A1:B2,4)')).toBe(err('#VALUE!'));
  });
});

describe('WRAPROWS and WRAPCOLS', () => {
  it('wraps a vector, padding the last line', () => {
    const { calc, rows } = setupEvaluator();
    expect(rows('=WRAPROWS({1,2,3,4,5},2)')).toEqual([
      [1, 2],
      [3, 4],
      [5, NA],
    ]);
    expect(rows('=WRAPCOLS({1;2;3},2,"-")')).toEqual([
      [1, 3],
      [2, '-'],
    ]);
    expect(calc('=WRAPROWS({1,2;3,4},2)')).toBe(err('#VALUE!'));
    expect(calc('=WRAPROWS({1,2},0)')).toBe(err('#NUM!'));
  });
});

describe('EXPAND', () => {
  it('grows an array with padding', () => {
    const { calc, rows } = setupEvaluator();
    expect(rows('=EXPAND({1,2},2)')).toEqual([
      [1, 2],
      [NA, NA],
    ]);
    expect(rows('=EXPAND({1;2},,3,0)')).toEqual([
      [1, 0, 0],
      [2, 0, 0],
    ]);
    expect(calc('=EXPAND({1,2;3,4},1)')).toBe(err('#VALUE!'));
    expect(calc('=EXPAND(1,100000,1000)')).toBe(err('#NUM!'));
  });
});
