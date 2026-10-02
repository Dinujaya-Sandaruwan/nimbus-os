import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('hypothesis tests', () => {
  const sample = () => {
    const sheet = mathSheet();
    sheet.column('A1', [3, 4, 5, 8, 9, 1, 2, 4, 5]);
    sheet.column('B1', [6, 19, 3, 2, 14, 4, 5, 17, 1]);
    return sheet;
  };

  it('runs t-tests of each type', () => {
    const { calc, near } = sample();
    near('=T.TEST(A1:A9,B1:B9,2,1)', 0.196016, 1e-6);
    near('=TTEST(A1:A9,B1:B9,1,1)', 0.098008, 1e-6);
    near('=T.TEST(A1:A9,B1:B9,2,2)', 0.19199588676039703);
    // Welch's degrees of freedom, 10.2552..., stay fractional as in Excel.
    near('=T.TEST(A1:A9,B1:B9,2,3)', 0.20229392336865548);
    expect(calc('=T.TEST(A1:A9,B1:B9,3,1)')).toBe(err('#NUM!'));
    expect(calc('=T.TEST(A1:A9,B1:B8,2,1)')).toBe(err('#N/A'));
    expect(calc('=T.TEST({1},{2},2,2)')).toBe(err('#DIV/0!'));
  });

  it('runs chi-squared, F and z tests', () => {
    const { calc, near } = mathSheet();
    const actual = '{58,35;11,25;10,23}';
    const expected = '{45.35,47.65;17.56,18.44;16.09,16.91}';
    near(`=CHISQ.TEST(${actual},${expected})`, 0.000308192, 1e-6);
    near(`=CHITEST(${actual},${expected})`, 0.000308192, 1e-6);
    expect(calc('=CHISQ.TEST({1,2},{1,2,3})')).toBe(err('#N/A'));
    expect(calc('=CHISQ.TEST({1,2},{1,0})')).toBe(err('#DIV/0!'));
    near('=F.TEST({6,7,9,15,21},{20,28,31,38,40})', 0.64831785, 1e-8);
    near('=FTEST({6,7,9,15,21},{20,28,31,38,40})', 0.64831785, 1e-8);
    expect(calc('=F.TEST({1,1},{1,2})')).toBe(err('#DIV/0!'));
    near('=Z.TEST({3,6,7,8,6,5,4,2,1,9},4)', 0.090574, 1e-6);
    near('=ZTEST({3,6,7,8,6,5,4,2,1,9},6)', 0.863043, 1e-6);
    near('=Z.TEST({1,2,3},2,1)', 0.5);
    expect(calc('=Z.TEST(C1:C3,1)')).toBe(err('#N/A'));
  });
});
