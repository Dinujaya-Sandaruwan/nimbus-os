import { describe, expect, it } from 'vitest';

import { cellError, type CellValue } from '../../model/values';
import { setupEvaluator } from '../testHost';

import { serialFromTime } from './dateTime';
import { functionNames } from './registry';
import { roundHalfAway } from './math';
import './index';

const err = cellError;

/** A Sheet1 with values in column B (B1 down) and the evaluator over it. */
function sheet(column: CellValue[] = []) {
  const setup = setupEvaluator();
  column.forEach((value, i) => {
    setup.host.set(`B${String(i + 1)}`, value);
  });
  return setup;
}

describe('math', () => {
  it('sums the numbers in ranges and coerces direct arguments', () => {
    const { calc } = sheet([1, '2', true, null, 4]);
    expect(calc('=SUM(B1:B5)')).toBe(5);
    expect(calc('=SUM(B:B)')).toBe(5);
    expect(calc('=SUM(B2,"3",TRUE)')).toBe(4);
    expect(calc('=SUM("x")')).toBe(err('#VALUE!'));
    expect(calc('=SUM({1,"2",TRUE})')).toBe(1);
    expect(calc('=SUM(B1:B5,1/0)')).toBe(err('#DIV/0!'));
    expect(calc('=SUM(1E308,1E308)')).toBe(err('#NUM!'));
  });

  it('rounds half away from zero', () => {
    const { calc } = sheet();
    expect(calc('=ROUND(2.5,0)')).toBe(3);
    expect(calc('=ROUND(-2.5,0)')).toBe(-3);
    expect(calc('=ROUND(2.675,2)')).toBe(2.68);
    expect(calc('=ROUND(1.005,2)')).toBe(1.01);
    expect(calc('=ROUND(1234.5,-2)')).toBe(1200);
    expect(calc('=ROUND(1.23456,3.9)')).toBe(1.235);
    expect(roundHalfAway(1e-7, 7)).toBe(1e-7);
    expect(roundHalfAway(123, -400)).toBe(0);
    expect(calc('=ABS(-3)')).toBe(3);
    expect(calc('=ABS("a")')).toBe(err('#VALUE!'));
  });

  it('sums cells meeting criteria', () => {
    const { host, calc } = sheet(['a', 'b', 'a', null, 'A']);
    for (const [row, value] of [10, 20, 30, 40, 50].entries())
      host.set(`C${String(row + 1)}`, value);
    expect(calc('=SUMIF(B1:B5,"a",C1:C5)')).toBe(90);
    expect(calc('=SUMIF(B1:B5,"",C1:C5)')).toBe(40);
    expect(calc('=SUMIF(B:B,"<>a",C:C)')).toBe(60);
    expect(calc('=SUMIF(C1:C5,">25")')).toBe(120);
    expect(calc('=SUMIF(B1:B5,"a",C1)')).toBe(90);
  });

  it('builds sequences', () => {
    const { calc, rows } = sheet();
    expect(rows('=SEQUENCE(2,3)')).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(rows('=SEQUENCE(3,,10,-5)')).toEqual([[10], [5], [0]]);
    expect(calc('=SEQUENCE(0)')).toBe(err('#CALC!'));
    expect(calc('=SEQUENCE(-1)')).toBe(err('#VALUE!'));
    expect(calc('=RAND()')).toBe(0.5);
  });
});

describe('statistical', () => {
  it('averages, counts and finds extremes as Excel does', () => {
    const { calc } = sheet([1, 'x', true, null, 4, err('#N/A')]);
    expect(calc('=AVERAGE(B1:B5)')).toBe(2.5);
    expect(calc('=AVERAGE(B4)')).toBe(err('#DIV/0!'));
    expect(calc('=AVERAGE(1,)')).toBe(0.5);
    expect(calc('=MIN(B1:B5)')).toBe(1);
    expect(calc('=MAX(B1:B5,-1)')).toBe(4);
    expect(calc('=MAX(B4)')).toBe(0);
    expect(calc('=MAX(B1:B6)')).toBe(err('#N/A'));
    expect(calc('=COUNT(B1:B6)')).toBe(2);
    expect(calc('=COUNT(1,"2","x",TRUE,1/0)')).toBe(3);
    expect(calc('=COUNTA(B1:B6)')).toBe(5);
    expect(calc('=COUNTA({1,"",TRUE})')).toBe(3);
  });

  it('counts cells meeting criteria without visiting every blank', () => {
    const { calc } = sheet([1, 'apple', 5, null, '5']);
    expect(calc('=COUNTIF(B1:B5,5)')).toBe(2);
    expect(calc('=COUNTIF(B1:B5,"<>5")')).toBe(3);
    expect(calc('=COUNTIF(B:B,"")')).toBe(1048576 - 4);
    expect(calc('=COUNTIF(B:B,"<>")')).toBe(4);
    expect(calc('=COUNTIF(B:B,"a*")')).toBe(1);
    expect(calc('=COUNTIF((B1,B2),1)')).toBe(err('#VALUE!'));
  });
});

describe('logical', () => {
  it('picks a branch, calculating only that one', () => {
    const { calc, rows } = sheet([5]);
    expect(calc('=IF(B1>3,"big","small")')).toBe('big');
    expect(calc('=IF(B1>9,"big")')).toBe(false);
    expect(calc('=IF(B1>3,,1/0)')).toBe(0);
    expect(calc('=IF("x",1,2)')).toBe(err('#VALUE!'));
    expect(calc('=IF(B1,B1:B2)')).toEqual(calc('=B1:B2'));
    expect(rows('=IF({TRUE,FALSE},{1,2},{3,4})')).toEqual([[1, 4]]);
    expect(calc('=IFERROR(1/0,"none")')).toBe('none');
    expect(rows('=IFERROR({1,#N/A},0)')).toEqual([[1, 0]]);
  });

  it('combines logicals', () => {
    const { calc } = sheet([true, 'text', 1, null]);
    expect(calc('=AND(B1:B4)')).toBe(true);
    expect(calc('=OR(B4)')).toBe(err('#VALUE!'));
    expect(calc('=AND(TRUE,0)')).toBe(false);
    expect(calc('=OR(FALSE,"TRUE")')).toBe(true);
    expect(calc('=AND("x")')).toBe(err('#VALUE!'));
    expect(calc('=OR({0,1})')).toBe(true);
    expect(calc('=NOT(0)')).toBe(true);
  });

  it('names values with LET', () => {
    const { calc } = sheet([3]);
    expect(calc('=LET(x,2,y,x*B1,x+y)')).toBe(8);
    expect(calc('=LET(x,1,LET(y,x+1,x+y))')).toBe(3);
    expect(calc('=LET(x,1,x,2)')).toBe(err('#VALUE!'));
    expect(calc('=LET(A1,1,A1)')).toBe(err('#NAME?'));
  });
});

describe('text', () => {
  it('joins and measures text', () => {
    const { calc } = sheet(['a', 1, true, null, 2.5]);
    expect(calc('=CONCAT(B1:B5,"!")')).toBe('a1TRUE2.5!');
    expect(calc('=CONCAT({"x","y";"z",1})')).toBe('xyz1');
    expect(calc('=LEN(B5)')).toBe(3);
    expect(calc('=LEN(1/0)')).toBe(err('#DIV/0!'));
  });
});

describe('lookup', () => {
  it('gives row and column numbers', () => {
    const { calc, rows } = sheet();
    expect(calc('=ROW()', 'C7')).toBe(7);
    expect(calc('=COLUMN()', 'C7')).toBe(3);
    expect(calc('=ROW(D4:E4)')).toBe(4);
    expect(rows('=ROW(D4:D6)')).toEqual([[4], [5], [6]]);
    expect(rows('=COLUMN(B1:D1)')).toEqual([[2, 3, 4]]);
  });

  it('indexes ranges and arrays', () => {
    const { calc, rows } = sheet([10, 20, 30]);
    expect(calc('=INDEX(B1:B3,2)')).toBe(20);
    expect(calc('=INDEX(B1:B3,4)')).toBe(err('#REF!'));
    expect(calc('=SUM(B1:INDEX(B1:B3,2))')).toBe(30);
    expect(calc('=INDEX({1,2,3},3)')).toBe(3);
    expect(calc('=INDEX({1,2;3,4},2,1)')).toBe(3);
    expect(rows('=INDEX({1,2;3,4},0,2)')).toEqual([[2], [4]]);
    expect(calc('=INDEX((B1:B3,C1:C3),1,1,3)')).toBe(err('#REF!'));
  });
});

describe('date and time', () => {
  it('counts days from 1899-12-30 in local time', () => {
    const noon = new Date(2024, 0, 1, 12).getTime();
    expect(serialFromTime(noon, false)).toBeCloseTo(45292.5, 8);
    expect(serialFromTime(noon, true)).toBeCloseTo(45292.5 - 1462, 8);
    const { calc } = sheet();
    expect(calc('=TODAY()')).toBe(Math.floor(serialFromTime(0, false)));
  });
});

describe('registry', () => {
  it('knows the core functions and calls unknown ones #NAME?', () => {
    expect(functionNames()).toEqual(
      expect.arrayContaining(['SUM', 'IF', 'LET', 'SEQUENCE', 'NOW', 'INDEX', 'COUNTIF']),
    );
    const { calc } = sheet();
    expect(calc('=NOSUCH(1)')).toBe(err('#NAME?'));
    expect(calc('=SUM()')).toBe(err('#VALUE!'));
  });
});
