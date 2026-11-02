import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('centre and order', () => {
  it('finds medians and modes', () => {
    const { calc, rows } = mathSheet();
    expect(calc('=MEDIAN(1,2,3,4,5)')).toBe(3);
    expect(calc('=MEDIAN(1,2,3,4,5,6)')).toBe(3.5);
    expect(calc('=MEDIAN(A1:A3)')).toBe(err('#NUM!'));
    expect(calc('=MODE.SNGL({5.6,4,4,3,2,4})')).toBe(4);
    expect(calc('=MODE({1,2,2,1})')).toBe(1);
    expect(calc('=MODE(1,2,3)')).toBe(err('#N/A'));
    expect(rows('=MODE.MULT({1,2,3,4,3,2,1,2,3,5,6,1})')).toEqual([[1], [2], [3]]);
  });

  it('picks the k-th largest and smallest', () => {
    const { calc } = mathSheet();
    expect(calc('=LARGE({3,5,3,5,4;4,2,4,6,7},3)')).toBe(5);
    expect(calc('=LARGE({3,5,3,5,4;4,2,4,6,7},7)')).toBe(4);
    expect(calc('=SMALL({3,4,5,2,3,4,6,4,7},4)')).toBe(4);
    expect(calc('=SMALL({1,4,8,3,7,12,54,8,23},2)')).toBe(3);
    expect(calc('=SMALL({1,4,8},1.5)')).toBe(4);
    expect(calc('=SMALL({1,4,8},0)')).toBe(err('#NUM!'));
    expect(calc('=LARGE({1,4,8},4)')).toBe(err('#NUM!'));
    expect(calc('=SUM(LARGE({1,4,8},{1,2}))')).toBe(12);
  });

  it('ranks numbers in a reference', () => {
    const { calc, column } = mathSheet();
    column('A2', [7, 3.5, 3.5, 1, 2]);
    expect(calc('=RANK.EQ(7,A2:A6,1)')).toBe(5);
    expect(calc('=RANK.EQ(2,A2:A6)')).toBe(4);
    expect(calc('=RANK.EQ(3.5,A2:A6,1)')).toBe(3);
    expect(calc('=RANK(3.5,A2:A6)')).toBe(2);
    expect(calc('=RANK.AVG(3.5,A2:A6,1)')).toBe(3.5);
    expect(calc('=RANK.EQ(5,A2:A6)')).toBe(err('#N/A'));
    column('B2', [89, 88, 92, 101, 94, 97, 95]);
    expect(calc('=RANK.AVG(94,B2:B8)')).toBe(4);
  });
});

describe('percentiles', () => {
  it('interpolates percentiles and quartiles', () => {
    const { calc, near } = mathSheet();
    near('=PERCENTILE.INC({1,3,2,4},0.3)', 1.9);
    near('=PERCENTILE({1,3,2,4},0.3)', 1.9);
    expect(calc('=PERCENTILE.INC({1,2},1.1)')).toBe(err('#NUM!'));
    const data = '{1,2,3,6,6,6,7,8,9}';
    expect(calc(`=PERCENTILE.EXC(${data},0.25)`)).toBe(2.5);
    expect(calc(`=PERCENTILE.EXC(${data},0)`)).toBe(err('#NUM!'));
    expect(calc(`=PERCENTILE.EXC(${data},0.01)`)).toBe(err('#NUM!'));
    expect(calc(`=PERCENTILE.EXC(${data},2)`)).toBe(err('#NUM!'));
    expect(calc('=QUARTILE.INC({1,2,4,7,8,9,10,12},1)')).toBe(3.5);
    expect(calc('=QUARTILE({1,2,4,7,8,9,10,12},4)')).toBe(12);
    expect(calc('=QUARTILE({1,2,4},5)')).toBe(err('#NUM!'));
    const exc = '{6,7,15,36,39,40,41,42,43,47,49}';
    expect(calc(`=QUARTILE.EXC(${exc},1)`)).toBe(15);
    expect(calc(`=QUARTILE.EXC(${exc},3)`)).toBe(43);
    expect(calc(`=QUARTILE.EXC(${exc},0)`)).toBe(err('#NUM!'));
  });

  it('gives percent ranks truncated to a significance', () => {
    const { calc } = mathSheet();
    const inc = '{13,12,11,8,4,3,2,1,1,1}';
    expect(calc(`=PERCENTRANK.INC(${inc},2)`)).toBe(0.333);
    expect(calc(`=PERCENTRANK.INC(${inc},4)`)).toBe(0.555);
    expect(calc(`=PERCENTRANK.INC(${inc},8)`)).toBe(0.666);
    expect(calc(`=PERCENTRANK(${inc},5)`)).toBe(0.583);
    expect(calc(`=PERCENTRANK.INC(${inc},14)`)).toBe(err('#N/A'));
    const exc = '{1,2,3,6,6,6,7,8,9}';
    expect(calc(`=PERCENTRANK.EXC(${exc},7)`)).toBe(0.7);
    expect(calc(`=PERCENTRANK.EXC(${exc},5.43)`)).toBe(0.381);
    expect(calc(`=PERCENTRANK.EXC(${exc},5.43,1)`)).toBe(0.3);
    expect(calc(`=PERCENTRANK.EXC(${exc},5,0)`)).toBe(err('#NUM!'));
  });
});

describe('spread and shape', () => {
  const strength = '{1345,1301,1368,1322,1310,1370,1318,1350,1303,1299}';

  it('gives standard deviations and variances', () => {
    const { calc, near } = mathSheet({ B1: 1, B2: true, B3: 'x' });
    near(`=STDEV.S(${strength})`, 27.46391572);
    near(`=STDEV(${strength})`, 27.46391572);
    near(`=STDEV.P(${strength})`, 26.05455814);
    near(`=STDEVP(${strength})`, 26.05455814);
    near(`=VAR.S(${strength})`, 754.2666667);
    near(`=VAR(${strength})`, 754.2666667);
    near(`=VAR.P(${strength})`, 678.84);
    near(`=VARP(${strength})`, 678.84);
    near('=VARA(B1:B3)', 1 / 3);
    near('=VARPA(B1:B3)', 2 / 9);
    near('=STDEVA(B1:B3)', Math.sqrt(1 / 3));
    near('=STDEVPA(B1:B3)', Math.sqrt(2 / 9));
    expect(calc('=VAR(B1:B3)')).toBe(err('#DIV/0!'));
    expect(calc('=STDEV(5)')).toBe(err('#DIV/0!'));
    expect(calc('=STDEV.P(5)')).toBe(0);
  });

  it('gives deviations and means', () => {
    const { calc, near } = mathSheet();
    near('=AVEDEV(4,5,6,7,5,4,3)', 1.020408163);
    expect(calc('=DEVSQ(4,5,8,7,11,4,3)')).toBe(48);
    near('=GEOMEAN(4,5,8,7,11,4,3)', 5.476986969);
    near('=HARMEAN(4,5,8,7,11,4,3)', 5.028375962);
    expect(calc('=GEOMEAN(4,0)')).toBe(err('#NUM!'));
    near('=TRIMMEAN({4,5,6,7,2,3,4,5,1,2,3},0.2)', 3.777777778);
    expect(calc('=TRIMMEAN({1,2},1)')).toBe(err('#NUM!'));
    near('=STANDARDIZE(42,40,1.5)', 1.333333333);
    expect(calc('=STANDARDIZE(42,40,0)')).toBe(err('#NUM!'));
  });

  it('measures kurtosis and skew', () => {
    const { calc, near } = mathSheet();
    const data = '{3,4,5,2,3,4,5,6,4,7}';
    near(`=KURT(${data})`, -0.151799637);
    near(`=SKEW(${data})`, 0.359543071);
    near(`=SKEW.P(${data})`, 0.303193339);
    expect(calc('=KURT(1,2,3)')).toBe(err('#DIV/0!'));
    expect(calc('=SKEW(1,1,1)')).toBe(err('#DIV/0!'));
  });
});

describe('frequency and probability', () => {
  it('counts values into bins', () => {
    const { rows } = mathSheet();
    expect(rows('=FREQUENCY({79,85,78,85,50,81,95,88,97},{70,79,89})')).toEqual([
      [1],
      [2],
      [4],
      [2],
    ]);
    expect(rows('=FREQUENCY({1,2,3,4},{3,1})')).toEqual([[2], [1], [1]]);
  });

  it('sums probabilities over a range of values', () => {
    const { calc, near } = mathSheet();
    near('=PROB({0,1,2,3},{0.2,0.3,0.1,0.4},2)', 0.1);
    near('=PROB({0,1,2,3},{0.2,0.3,0.1,0.4},1,3)', 0.8);
    expect(calc('=PROB({0,1},{0.2,0.3},1)')).toBe(err('#NUM!'));
    expect(calc('=PROB({0,1},{0.2,0.3,0.5},1)')).toBe(err('#N/A'));
  });
});
