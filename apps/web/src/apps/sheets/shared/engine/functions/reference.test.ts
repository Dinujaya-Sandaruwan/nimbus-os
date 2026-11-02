import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEngine } from '../engineTestUtils';
import { setupEvaluator } from '../testHost';

import './lookup';
import './math';
import './reference';

const err = cellError;

/** 1 to 9 in A1:C3 row by row, and Sheet2!A1 holding 100. */
function grid() {
  const setup = setupEvaluator();
  for (let i = 0; i < 9; i++)
    setup.host.set(`${'ABC'.charAt(i % 3)}${String(Math.floor(i / 3) + 1)}`, i + 1);
  setup.host.set('A1', 100, 2);
  setup.host.set('B2', 'Sheet2 B2', 3);
  return setup;
}

describe('OFFSET', () => {
  it('moves and resizes a reference', () => {
    const { calc, rows } = grid();
    expect(calc('=OFFSET(A1,1,1)')).toBe(5);
    expect(calc('=SUM(OFFSET(A1,1,0,2,3))')).toBe(39);
    expect(rows('=OFFSET(A1:B2,1,1)')).toEqual([
      [5, 6],
      [8, 9],
    ]);
    expect(calc('=SUM(OFFSET(C3,0,0,-2,-2))')).toBe(28);
    expect(calc('=ROWS(OFFSET(A1,0,0,5))')).toBe(5);
    expect(calc('=OFFSET(A1,-1,0)')).toBe(err('#REF!'));
    expect(calc('=OFFSET(A1,0,0,0)')).toBe(err('#REF!'));
    expect(calc('=OFFSET({1},0,0)')).toBe(err('#VALUE!'));
    expect(calc('=SUM(A1:OFFSET(A1,2,0))')).toBe(12);
  });
});

describe('INDIRECT', () => {
  it('reads A1 text, sheet-qualified, ranges and names', () => {
    const { host, calc } = grid();
    host.names.set('MIDDLE', 'Sheet1!$B$2');
    host.names.set('TEN', '10');
    expect(calc('=INDIRECT("B2")')).toBe(5);
    expect(calc('=INDIRECT("b"&3)')).toBe(8);
    expect(calc('=SUM(INDIRECT("A1:C1"))')).toBe(6);
    expect(calc('=SUM(INDIRECT("C:C"))')).toBe(18);
    expect(calc('=INDIRECT("Sheet2!A1")')).toBe(100);
    expect(calc('=INDIRECT("\'Sheet3\'!B2")')).toBe('Sheet2 B2');
    expect(calc('=INDIRECT("Middle")')).toBe(5);
    expect(calc('=INDIRECT("Ten")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("Nope!A1")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("1+1")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("=A1")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("[Book1]Sheet1!A1")')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("Sheet1:Sheet2!A1")')).toBe(err('#REF!'));
    expect(calc('=LET(x,A1,INDIRECT("x"))')).toBe(err('#REF!'));
  });

  it('reads R1C1 text, relative to the calling cell', () => {
    const { calc } = grid();
    expect(calc('=INDIRECT("R2C3",FALSE)')).toBe(6);
    expect(calc('=INDIRECT("R[1]C[-1]",FALSE)', 'B1')).toBe(4);
    expect(calc('=INDIRECT("RC",FALSE)', 'C3')).toBe(9);
    expect(calc('=SUM(INDIRECT("R1C1:R2C2",FALSE))')).toBe(12);
    expect(calc('=SUM(INDIRECT("R3",FALSE))')).toBe(24);
    expect(calc('=SUM(INDIRECT("C[1]",FALSE))', 'A5')).toBe(15);
    expect(calc('=INDIRECT("Sheet2!R1C1",FALSE)')).toBe(100);
    expect(calc('=INDIRECT("R0C1",FALSE)')).toBe(err('#REF!'));
    expect(calc('=INDIRECT("A1",FALSE)')).toBe(err('#REF!'));
  });

  it('recalculates when the cell it points at changes', () => {
    const { set, get } = setupEngine();
    set('A1', 5);
    set('B1', 'A1');
    set('C1', '=INDIRECT(B1)*2');
    set('D1', '=SUM(OFFSET(A1,0,0,1,1))');
    expect(get('C1')).toBe(10);
    set('A1', 7);
    expect(get('C1')).toBe(14);
    expect(get('D1')).toBe(7);
  });
});

describe('ADDRESS', () => {
  it('spells addresses with each abs_num and style', () => {
    const { calc } = grid();
    expect(calc('=ADDRESS(2,3)')).toBe('$C$2');
    expect(calc('=ADDRESS(2,3,2)')).toBe('C$2');
    expect(calc('=ADDRESS(2,3,3)')).toBe('$C2');
    expect(calc('=ADDRESS(2,3,4)')).toBe('C2');
    expect(calc('=ADDRESS(2,3,2,FALSE)')).toBe('R2C[3]');
    expect(calc('=ADDRESS(2,3,4,FALSE)')).toBe('R[2]C[3]');
    expect(calc('=ADDRESS(2,3,1,FALSE,"[Book1]Sheet1")')).toBe("'[Book1]Sheet1'!R2C3");
    expect(calc('=ADDRESS(2,3,1,FALSE,"EXCEL SHEET")')).toBe("'EXCEL SHEET'!R2C3");
    expect(calc('=ADDRESS(1,16384,4,TRUE,"Data")')).toBe('Data!XFD1');
    expect(calc('=ADDRESS(0,1)')).toBe(err('#VALUE!'));
    expect(calc('=ADDRESS(1,16385)')).toBe(err('#VALUE!'));
    expect(calc('=ADDRESS(1,1,5)')).toBe(err('#VALUE!'));
  });
});

describe('TRIMRANGE, HYPERLINK and GETPIVOTDATA', () => {
  it('trims blank outer rows and columns', () => {
    const { host, calc } = setupEvaluator();
    host.set('B3', 1);
    host.set('C5', 2);
    expect(calc('=ROWS(TRIMRANGE(A1:E10))')).toBe(3);
    expect(calc('=COLUMNS(TRIMRANGE(A1:E10))')).toBe(2);
    expect(calc('=ROWS(TRIMRANGE(A1:E10,2))')).toBe(5);
    expect(calc('=ROWS(TRIMRANGE(A1:E10,0))')).toBe(10);
    expect(calc('=TRIMRANGE(F1:G2)')).toBe(err('#REF!'));
  });

  it('shows the friendly name of a link, and has no pivot data without a host', () => {
    const { calc } = setupEvaluator();
    expect(calc('=HYPERLINK("https://example.com","Example")')).toBe('Example');
    expect(calc('=HYPERLINK("https://example.com")')).toBe('https://example.com');
    expect(calc('=GETPIVOTDATA("Sales",A1)')).toBe(err('#REF!'));
  });

  it('asks the host for pivot data by value field, table cell and item pairs', () => {
    const { host, calc } = setupEvaluator();
    const asked: unknown[] = [];
    host.pivot = (request) => {
      asked.push(request);
      return request.pairs.length ? 30 : undefined;
    };
    expect(calc('=GETPIVOTDATA("Sum of Sales",Sheet2!B3:D9,"Region","West",B1,2)')).toBe(30);
    expect(asked[0]).toEqual({
      dataField: 'Sum of Sales',
      sheetId: 2,
      row: 2,
      col: 1,
      pairs: [
        { field: 'Region', item: 'West' },
        { field: '', item: 2 },
      ],
    });
    expect(calc('=GETPIVOTDATA("Sum of Sales",A3)')).toBe(err('#REF!'));
    expect(calc('=GETPIVOTDATA("Sum of Sales",A3,"Region")')).toBe(err('#REF!'));
    expect(calc('=GETPIVOTDATA("Sum of Sales","A3","Region","West")')).toBe(err('#REF!'));
    expect(calc('=GETPIVOTDATA(NA(),A3,"Region","West")')).toBe(err('#N/A'));
  });
});
