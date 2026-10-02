import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('matrices', () => {
  it('multiplies matrices', () => {
    const { calc, rows } = mathSheet({ A1: 1, B1: 3, A2: 7, B2: 2, D1: 2, E1: 0, D2: 0, E2: 2 });
    expect(rows('=MMULT(A1:B2,D1:E2)')).toEqual([
      [2, 6],
      [14, 4],
    ]);
    expect(calc('=MMULT({1,2,3},{4;5;6})')).toBe(32);
    expect(rows('=MMULT({1;2},{3,4})')).toEqual([
      [3, 4],
      [6, 8],
    ]);
    expect(calc('=MMULT({1,2},{1,2})')).toBe(err('#VALUE!'));
    expect(calc('=MMULT(A1:B3,D1:E2)')).toBe(err('#VALUE!'));
    expect(calc('=MMULT({1,"a"},{1;2})')).toBe(err('#VALUE!'));
  });

  it('finds determinants', () => {
    const { calc, near } = mathSheet();
    near('=MDETERM({1,3,8,5;1,3,6,1;1,1,1,0;7,3,10,2})', 88);
    near('=MDETERM({3,6,1;1,1,0;3,10,2})', 1);
    near('=MDETERM({3,6;1,1})', -3);
    expect(calc('=MDETERM({1,3,8,5;1,3,6,1})')).toBe(err('#VALUE!'));
    expect(calc('=MDETERM({1,2;2,4})')).toBe(0);
    expect(calc('=MDETERM(5)')).toBe(5);
  });

  it('inverts matrices', () => {
    const { calc, nearRows } = mathSheet();
    nearRows('=MINVERSE({4,-1;2,0})', [
      [0, 0.5],
      [-1, 2],
    ]);
    nearRows('=MINVERSE({1,2,1;3,4,-1;0,2,0})', [
      [0.25, 0.25, -0.75],
      [0, 0, 0.5],
      [0.75, -0.25, -0.25],
    ]);
    expect(calc('=MINVERSE({1,2;2,4})')).toBe(err('#NUM!'));
    expect(calc('=MINVERSE({1,2})')).toBe(err('#VALUE!'));
  });

  it('builds identity matrices', () => {
    const { calc, rows } = mathSheet();
    expect(rows('=MUNIT(3)')).toEqual([
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]);
    expect(calc('=MUNIT(0)')).toBe(err('#VALUE!'));
  });
});
