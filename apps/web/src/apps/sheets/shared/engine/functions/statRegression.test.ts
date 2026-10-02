import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('correlation and simple regression', () => {
  it('correlates two arrays', () => {
    const { calc, near } = mathSheet();
    near('=CORREL({3,2,4,5,6},{9,7,12,15,17})', 0.997054486);
    near('=PEARSON({9,7,5,3,1},{10,6,1,5,3})', 0.699379, 1e-6);
    near('=RSQ({2,3,9,1,8,7,5},{6,5,11,7,5,4,4})', 0.05795, 1e-4);
    near('=COVAR({3,2,4,5,6},{9,7,12,15,17})', 5.2);
    near('=COVARIANCE.P({3,2,4,5,6},{9,7,12,15,17})', 5.2);
    near('=COVARIANCE.S({2,4,8},{5,11,12})', 9.666666667);
    expect(calc('=CORREL({1,2},{1,2,3})')).toBe(err('#N/A'));
    expect(calc('=CORREL({1,1},{1,2})')).toBe(err('#DIV/0!'));
    expect(calc('=COVARIANCE.S({1},{2})')).toBe(err('#DIV/0!'));
  });

  it('fits a line through pairs', () => {
    const { calc, near } = mathSheet();
    const ys = '{2,3,9,1,8,7,5}';
    const xs = '{6,5,11,7,5,4,4}';
    near(`=SLOPE(${ys},${xs})`, 0.305556, 1e-5);
    near('=INTERCEPT({2,3,9,1,8},{6,5,11,7,5})', 0.0483871, 1e-5);
    near(`=STEYX(${ys},${xs})`, 3.305719, 1e-6);
    near('=FORECAST(30,{6,7,9,15,21},{20,28,31,38,40})', 10.607253, 1e-7);
    near('=FORECAST.LINEAR(30,{6,7,9,15,21},{20,28,31,38,40})', 10.607253, 1e-7);
    expect(calc('=SLOPE({1,2},{3,3})')).toBe(err('#DIV/0!'));
    expect(calc('=STEYX({1,2},{3,4})')).toBe(err('#DIV/0!'));
  });

  it('applies the Fisher transformation', () => {
    const { calc, near } = mathSheet();
    near('=FISHER(0.75)', 0.972955075);
    near('=FISHERINV(0.972955)', 0.75, 1e-6);
    expect(calc('=FISHER(1)')).toBe(err('#NUM!'));
  });
});

describe('LINEST and LOGEST', () => {
  it('fits one variable, with statistics', () => {
    const { nearRows } = mathSheet();
    nearRows('=LINEST({2,4,5,4,5},{1,2,3,4,5},TRUE,TRUE)', [
      [0.6, 2.2],
      [0.282842712, 0.938083152],
      [0.6, 0.894427191],
      [4.5, 3],
      [3.6, 2.4],
    ]);
    nearRows('=LINEST({2,4,5,4,5})', [[0.6, 2.2]]);
    nearRows('=LINEST({2;4;5;4;5},{1;2;3;4;5},FALSE)', [[1.2, 0]]);
  });

  it('fits several variables as Excel does', () => {
    const { nearRows, column } = mathSheet();
    column('A1', [2310, 2333, 2356, 2379, 2402, 2425, 2448, 2471, 2494, 2517, 2540]);
    column('B1', [2, 2, 3, 3, 2, 4, 2, 2, 3, 4, 2]);
    column('C1', [2, 2, 1.5, 2, 3, 2, 1.5, 2, 3, 4, 3]);
    column('D1', [20, 12, 33, 43, 53, 23, 99, 34, 23, 55, 22]);
    column('E1', [142000, 144000, 151000, 150000, 139000, 169000, 126000, 142900, 163000]);
    column('E10', [169000, 149000]);
    nearRows('=LINEST(E1:E11,A1:D11,TRUE,TRUE)', [
      [-234.2371645, 2553.21066, 12529.76817, 27.64138737, 52317.83051],
      [13.26801148, 530.6691519, 400.0668382, 5.429374042, 12237.3616],
      [0.996747993, 970.5784629, '#N/A', '#N/A', '#N/A'],
      // F from Excel's own ssreg and ssresid; its help page prints 459.753655.
      [459.7536742, 6, '#N/A', '#N/A', '#N/A'],
      [1732393319, 5652135.316, '#N/A', '#N/A', '#N/A'],
    ]);
  });

  it('drops a variable that repeats another', () => {
    const { nearRows } = mathSheet();
    nearRows('=LINEST({2;4;5;4;5},{1,2;2,4;3,6;4,8;5,10})', [[0, 0.6, 2.2]]);
  });

  it('fits exponential curves', () => {
    const { calc, nearRows } = mathSheet();
    const ys = '{33100,47300,69000,102000,150000,220000}';
    nearRows(`=LOGEST(${ys},{11,12,13,14,15,16})`, [[1.463275628, 495.3047702]]);
    expect(calc('=LOGEST({1,-2},{1,2})')).toBe(err('#NUM!'));
  });

  it('needs shapes that fit and numbers throughout', () => {
    const { calc } = mathSheet();
    expect(calc('=LINEST({1,2,3},{1,2})')).toBe(err('#REF!'));
    expect(calc('=LINEST({1,"a",3})')).toBe(err('#VALUE!'));
  });
});

describe('TREND and GROWTH', () => {
  const costs =
    '{133890;135000;135790;137300;138130;139100;139900;141120;141890;143230;144000;145290}';
  const months = '{1;2;3;4;5;6;7;8;9;10;11;12}';

  it('extends a straight line', () => {
    const { nearRows } = mathSheet();
    nearRows(
      `=TREND(${costs},${months},{13;14;15;16;17})`,
      [[146171.5152], [147189.697], [148207.8788], [149226.0606], [150244.2424]],
      1e-9,
    );
    const fitted = mathSheet().calc(`=INDEX(TREND(${costs},${months}),1)`);
    expect(fitted).toBeCloseTo(133953.3333, 3);
  });

  it('extends an exponential curve', () => {
    const { nearRows } = mathSheet();
    const ys = '{33100;47300;69000;102000;150000;220000}';
    const xs = '{11;12;13;14;15;16}';
    nearRows(`=GROWTH(${ys},${xs})`, [
      [32618.20377],
      [47729.42261],
      [69841.30086],
      [102197.0734],
      [149542.4867],
      [218821.8762],
    ]);
    nearRows(`=GROWTH(${ys},${xs},{17;18})`, [[320196.7184], [468536.0539]]);
  });
});
