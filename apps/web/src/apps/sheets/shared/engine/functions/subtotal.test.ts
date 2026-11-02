import { describe, expect, it } from 'vitest';

import { parseA1 } from '../../model/address';
import { cellError, type CellValue } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

/** A sheet with `values` down column A and a SUBTOTAL formula's result below them. */
function totals(values: CellValue[]) {
  const sheet = mathSheet();
  sheet.column('A1', values);
  const key = (a1: string) => {
    const ref = parseA1(a1);
    if (!ref) throw new Error(a1);
    return { row: ref.top, cell: `1:${String(ref.top)}:${String(ref.left)}` };
  };
  /** Puts a formula and the value it gave in a cell. */
  const formula = (a1: string, text: string, value: CellValue) => {
    sheet.host.set(a1, value);
    sheet.host.formulas.set(key(a1).cell, text);
  };
  const hide = (a1: string, how: 'filtered' | 'hidden' = 'hidden') => {
    sheet.host.hiddenRows.set(`1:${String(key(a1).row)}`, how);
  };
  return { ...sheet, formula, hide };
}

describe('SUBTOTAL', () => {
  it('totals a range by function number', () => {
    const { calc, near } = totals([120, 10, 150, 23]);
    expect(calc('=SUBTOTAL(9,A1:A4)')).toBe(303);
    near('=SUBTOTAL(1,A1:A4)', 75.75);
    expect(calc('=SUBTOTAL(2,A1:A4)')).toBe(4);
    expect(calc('=SUBTOTAL(4,A1:A4)')).toBe(150);
    expect(calc('=SUBTOTAL(109,A1:A2,A3:A4)')).toBe(303);
    expect(calc('=SUBTOTAL(12,A1:A4)')).toBe(err('#VALUE!'));
    expect(calc('=SUBTOTAL(9,{1,2})')).toBe(err('#VALUE!'));
  });

  it('leaves out other subtotals in the range', () => {
    const { calc, formula } = totals([120, 10, 150, 23]);
    formula('A5', '=SUBTOTAL(9,A1:A4)', 303);
    formula('A6', '=1+AGGREGATE(9,0,A1:A4)', 304);
    formula('A7', '=SUM(A1:A2)', 130);
    expect(calc('=SUBTOTAL(9,A1:A7)')).toBe(433);
    expect(calc('=SUM(A1:A7)')).toBe(1040);
  });

  it('leaves out hidden rows for 101 to 111, filtered rows always', () => {
    const { calc, hide } = totals([120, 10, 150, 23]);
    hide('A2');
    hide('A3', 'filtered');
    expect(calc('=SUBTOTAL(9,A1:A4)')).toBe(153);
    expect(calc('=SUBTOTAL(109,A1:A4)')).toBe(143);
    expect(calc('=SUBTOTAL(103,A1:A4)')).toBe(2);
  });

  it('passes errors on', () => {
    const { calc } = totals([1, err('#N/A'), 3]);
    expect(calc('=SUBTOTAL(9,A1:A3)')).toBe(err('#N/A'));
    expect(calc('=SUBTOTAL(2,A1:A3)')).toBe(2);
    expect(calc('=SUBTOTAL(3,A1:A3)')).toBe(3);
  });
});

describe('AGGREGATE', () => {
  const data = [err('#DIV/0!'), 72, 30, err('#NUM!'), 31, 96, 32, 81, 33, 53, 34];
  const more = [82, 65, 95, 63, 53, 71, 55, 83, 100, 91, 89];

  it('ignores errors when the options say so', () => {
    const { calc, column } = totals(data);
    column('B1', more);
    expect(calc('=AGGREGATE(4,6,A1:A11)')).toBe(96);
    expect(calc('=AGGREGATE(4,4,A1:A11)')).toBe(err('#DIV/0!'));
    expect(calc('=AGGREGATE(14,6,A1:A11,3)')).toBe(72);
    expect(calc('=AGGREGATE(15,6,A1:A11)')).toBe(err('#VALUE!'));
    expect(calc('=AGGREGATE(12,6,A1:A11,B1:B11)')).toBe(68);
    expect(calc('=AGGREGATE(9,3,A1:A11)')).toBe(462);
  });

  it('takes computed arrays for 14 to 19', () => {
    const { calc, rows, column } = totals(data);
    column('B1', more);
    expect(calc('=AGGREGATE(15,6,B1:B11/(B1:B11>80),1)')).toBe(82);
    expect(calc('=AGGREGATE(14,6,1/(A1:A11>50)*A1:A11,2)')).toBe(81);
    expect(rows('=AGGREGATE(14,6,A1:A11,{1;2})')).toEqual([[96], [81]]);
    expect(calc('=AGGREGATE(16,6,A1:A11,0.5)')).toBe(34);
    expect(calc('=AGGREGATE(9,6,{1,2})')).toBe(err('#VALUE!'));
    expect(calc('=AGGREGATE(20,6,A1:A11)')).toBe(err('#VALUE!'));
    expect(calc('=AGGREGATE(9,8,A1:A11)')).toBe(err('#VALUE!'));
  });

  it('leaves out hidden rows and nested totals by option', () => {
    const { calc, formula, hide } = totals([10, 20, 30]);
    formula('A4', '=SUBTOTAL(9,A1:A3)', 60);
    hide('A2');
    expect(calc('=AGGREGATE(9,0,A1:A4)')).toBe(60);
    expect(calc('=AGGREGATE(9,1,A1:A4)')).toBe(40);
    expect(calc('=AGGREGATE(9,4,A1:A4)')).toBe(120);
    expect(calc('=AGGREGATE(9,5,A1:A4)')).toBe(100);
  });
});
