import { describe, expect, it } from 'vitest';

import { putCell } from '../../../shared/model/cells';
import { parseSqref } from '../../../shared/model/rangeList';
import { createSheet } from '../../../shared/model/sheet';
import { createValidation, type DataValidation } from '../../../shared/model/validation';
import { cellError, type CellValue } from '../../../shared/model/values';

import {
  checkValidation,
  invalidCells,
  listItems,
  literalItems,
  ruleAt,
  type ValidationContext,
} from './check';

const rule = (patch: Partial<DataValidation>): DataValidation => ({
  ...createValidation(parseSqref('B2:B10')),
  ...patch,
});

/** Numbers are numbers, R holds a range's values, and anything else is looked up in `named`. */
const ctx = (named: Record<string, CellValue | CellValue[][]> = {}): ValidationContext => ({
  evaluate: (formula, at, base) => {
    if (formula in named) return named[formula] ?? null;
    if (formula === 'OFFSET') return at.row - base.row;
    return Number(formula);
  },
});

const at = { row: 1, col: 1 };
const check = (r: DataValidation, value: CellValue, c = ctx()) => checkValidation(r, value, at, c);

describe('checkValidation', () => {
  it('compares whole numbers and decimals', () => {
    const whole = rule({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' });
    expect(check(whole, 5)).toBe(true);
    expect(check(whole, 5.5)).toBe(false);
    expect(check(whole, 11)).toBe(false);
    expect(check(whole, 'five')).toBe(false);
    expect(check(whole, true)).toBe(false);
    const decimal = rule({ type: 'decimal', operator: 'greaterThan', formula1: '0.5' });
    expect(check(decimal, 0.6)).toBe(true);
    expect(check(decimal, 0.5)).toBe(false);
    expect(
      check(rule({ type: 'decimal', operator: 'notBetween', formula1: '1', formula2: '2' }), 1.5),
    ).toBe(false);
  });

  it('lets blanks through only with Ignore blank', () => {
    const whole = rule({ type: 'whole', operator: 'equal', formula1: '1' });
    expect(check(whole, null)).toBe(true);
    expect(check({ ...whole, allowBlank: false }, null)).toBe(false);
    expect(check({ ...whole, allowBlank: false }, '')).toBe(false);
  });

  it('measures text length, and checks dates and times as serials', () => {
    const length = rule({ type: 'textLength', operator: 'lessThanOrEqual', formula1: '3' });
    expect(check(length, 'abc')).toBe(true);
    expect(check(length, 'abcd')).toBe(false);
    expect(check(length, 1234)).toBe(false);
    expect(check(length, true)).toBe(false);
    const date = rule({ type: 'date', operator: 'greaterThanOrEqual', formula1: '45292' });
    expect(check(date, 45300)).toBe(true);
    expect(check(date, '2024-01-01')).toBe(false);
    expect(check(rule({ type: 'time', operator: 'lessThan', formula1: '0.5' }), 0.25)).toBe(true);
  });

  it('refuses a value when a bound is not a number', () => {
    const r = rule({ type: 'whole', operator: 'greaterThan', formula1: 'BAD' });
    expect(check(r, 3, ctx({ BAD: cellError('#REF!') }))).toBe(false);
  });

  it('matches literal lists by exact text and range lists ignoring case', () => {
    const literal = rule({ type: 'list', formula1: '"Yes,No, Maybe"' });
    expect(check(literal, 'Yes')).toBe(true);
    expect(check(literal, 'yes')).toBe(false);
    expect(check(literal, 'Maybe')).toBe(false);
    expect(check(literal, ' Maybe')).toBe(true);
    const range = rule({ type: 'list', formula1: 'R' });
    const c = ctx({ R: [['Red'], [1], ['Blue']] });
    expect(check(range, 'RED', c)).toBe(true);
    expect(check(range, 1, c)).toBe(true);
    expect(check(range, '1', c)).toBe(false);
    expect(check(range, 'Green', c)).toBe(false);
  });

  it('allows anything when Ignore blank is on and the source range has a blank', () => {
    const c = ctx({ R: [['Red'], [null]] });
    expect(check(rule({ type: 'list', formula1: 'R' }), 'Green', c)).toBe(true);
    expect(check(rule({ type: 'list', formula1: 'R', allowBlank: false }), 'Green', c)).toBe(false);
  });

  it('passes a custom formula that is TRUE or a non-zero number, at the cell checked', () => {
    const custom = rule({ type: 'custom', formula1: 'OFFSET' });
    expect(checkValidation(custom, 'x', { row: 1, col: 1 }, ctx())).toBe(false);
    expect(checkValidation(custom, 'x', { row: 3, col: 1 }, ctx())).toBe(true);
    expect(check(rule({ type: 'custom', formula1: 'T' }), 'x', ctx({ T: true }))).toBe(true);
    expect(check(rule({ type: 'custom', formula1: 'T' }), 'x', ctx({ T: 'TRUE' }))).toBe(false);
  });

  it('takes any value under Any value', () => {
    expect(check(rule({ allowBlank: false }), null)).toBe(true);
  });
});

describe('lists', () => {
  it('unquotes literal lists and lists range values as text', () => {
    expect(literalItems('"a,""b"",c"')).toEqual(['a', '"b"', 'c']);
    expect(literalItems('A1:A3')).toBeUndefined();
    const range = rule({ type: 'list', formula1: 'R' });
    expect(
      listItems(
        range,
        at,
        ctx({
          R: [
            [1, true],
            ['x', null],
          ],
        }),
      ),
    ).toEqual(['1', 'TRUE', 'x', '']);
  });
});

describe('ruleAt and invalidCells', () => {
  it('takes the first rule covering a cell', () => {
    const a = rule({ ranges: parseSqref('A1:A5') });
    const b = rule({ ranges: parseSqref('A3:A9') });
    expect(ruleAt([a, b], 3, 0)).toBe(a);
    expect(ruleAt([a, b], 7, 0)).toBe(b);
    expect(ruleAt([a, b], 7, 1)).toBeUndefined();
  });

  it('circles invalid values, and blanks only where Ignore blank is off', () => {
    const sheet = createSheet(1, 'Sheet1');
    for (const [row, value] of [
      [0, 5],
      [1, 50],
      [3, 'x'],
      [5, 7],
    ] as const)
      putCell(sheet, row, 0, { value });
    putCell(sheet, 5, 2, { value: 1 });
    sheet.validations = [
      rule({ ranges: parseSqref('A1:A6'), type: 'whole', operator: 'lessThan', formula1: '10' }),
      rule({
        ranges: parseSqref('B1:B9'),
        type: 'whole',
        operator: 'lessThan',
        formula1: '10',
        allowBlank: false,
      }),
    ];
    expect(invalidCells(sheet, ctx())).toEqual([
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 1 },
      { row: 3, col: 0 },
      { row: 3, col: 1 },
      { row: 4, col: 1 },
      { row: 5, col: 1 },
    ]);
    expect(invalidCells(sheet, ctx(), 2)).toHaveLength(2);
  });
});
