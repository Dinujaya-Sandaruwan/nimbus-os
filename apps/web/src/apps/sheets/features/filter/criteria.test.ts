import { describe, expect, it } from 'vitest';

import { DEFAULT_STYLE, styleId } from '../../shared/model/styles';
import { cellError, type CellValue } from '../../shared/model/values';

import { cellFillColor, cellFontColor, cellLook, resolveSheetColor } from './cellLook';
import {
  conditionTest,
  customTest,
  hasWildcards,
  inDateGroup,
  valuesTest,
  wildcardRegExp,
} from './criteria';
import { serial, testBook } from './filterTestUtils';

const look = (
  value: CellValue,
  text = value === null ? '' : typeof value === 'object' ? value.error : String(value),
) => ({ value, text });

describe('cellLook', () => {
  it('shows a cell through its number format and reads dates', () => {
    const { sheet, ctx, style } = testBook([[1234.5, serial(2024, 3, 9), 'x', null, true]]);
    style(0, 0, { numFmt: '#,##0.00' });
    style(0, 1, { numFmt: 'd-mmm-yy' });
    expect(cellLook(sheet, 0, 0, ctx)).toEqual({ value: 1234.5, text: '1,234.50' });
    expect(cellLook(sheet, 0, 1, ctx).text).toBe('9-Mar-24');
    expect(cellLook(sheet, 0, 1, ctx).date).toMatchObject({ year: 2024, month: 3, day: 9 });
    expect(cellLook(sheet, 0, 2, ctx)).toEqual({ value: 'x', text: 'x' });
    expect(cellLook(sheet, 0, 3, ctx)).toEqual({ value: null, text: '' });
    expect(cellLook(sheet, 0, 4, ctx).text).toBe('TRUE');
  });

  it('uses a row or column style for a cell without one', () => {
    const { sheet, ctx, workbook } = testBook([[0.5]]);
    sheet.colStyles.set(0, styleId(workbook.styles, { ...DEFAULT_STYLE, numFmt: '0%' }));
    expect(cellLook(sheet, 0, 0, ctx).text).toBe('50%');
  });
});

describe('colours', () => {
  it('resolves theme colours with tint so they match the same RGB', () => {
    const { ctx } = testBook();
    expect(resolveSheetColor({ theme: 4 }, ctx.theme)).toBe('#4472c4');
    expect(resolveSheetColor({ theme: 1 }, ctx.theme)).toBe('#000000');
    expect(resolveSheetColor({ theme: 0, tint: -0.5 }, ctx.theme)).toBe('#808080');
    expect(resolveSheetColor('#FF0000', ctx.theme)).toBe('#ff0000');
    expect(resolveSheetColor(null, ctx.theme)).toBeNull();
  });

  it('reads a cell fill (none for No Fill) and font colour (null for Automatic)', () => {
    const { sheet, ctx, style } = testBook([[1, 2]]);
    style(0, 0, { fill: { pattern: 'solid', color: { theme: 4 } }, fontColor: '#FF0000' });
    expect(cellFillColor(sheet, 0, 0, ctx)).toBe('#4472c4');
    expect(cellFontColor(sheet, 0, 0, ctx)).toBe('#ff0000');
    expect(cellFillColor(sheet, 0, 1, ctx)).toBeNull();
    expect(cellFontColor(sheet, 0, 1, ctx)).toBeNull();
  });
});

describe('wildcards', () => {
  it('matches ? and *, with ~ escaping them, ignoring case', () => {
    expect(wildcardRegExp('a?c').test('ABC')).toBe(true);
    expect(wildcardRegExp('a?c').test('abbc')).toBe(false);
    expect(wildcardRegExp('*east').test('North-East')).toBe(true);
    expect(wildcardRegExp('why~?').test('why?')).toBe(true);
    expect(wildcardRegExp('why~?').test('whyx')).toBe(false);
    expect(wildcardRegExp('~*').test('*')).toBe(true);
    expect(wildcardRegExp('a.b(').test('a.b(')).toBe(true);
    expect(wildcardRegExp('b', false).test('abc')).toBe(true);
    expect(hasWildcards('a*')).toBe(true);
    expect(hasWildcards('a~*')).toBe(false);
    expect(hasWildcards('a~~*')).toBe(true);
  });
});

describe('conditionTest', () => {
  const test = (operator: Parameters<typeof conditionTest>[0]['operator'], value: string) =>
    conditionTest({ operator, value }, 1900, 2026);

  it('compares numbers as numbers and text with text', () => {
    expect(test('greaterThan', '10')(look(11))).toBe(true);
    expect(test('greaterThan', '10')(look(9))).toBe(false);
    expect(test('greaterThan', '10')(look('20'))).toBe(false);
    expect(test('lessThanOrEqual', '10')(look(10))).toBe(true);
    expect(test('greaterThanOrEqual', 'm')(look('Mango'))).toBe(true);
    expect(test('lessThan', 'm')(look('apple'))).toBe(true);
    expect(test('lessThan', 'm')(look(1))).toBe(false);
    expect(test('lessThan', '10')(look(null))).toBe(false);
  });

  it('reads dates typed as criteria', () => {
    expect(test('greaterThan', '3/1/2024')(look(serial(2024, 3, 2)))).toBe(true);
    expect(test('equal', '3/1/2024')(look(serial(2024, 3, 1), '1-Mar-24'))).toBe(true);
  });

  it('matches what a cell shows, or its number, for equals', () => {
    expect(test('equal', 'apple')(look('APPLE'))).toBe(true);
    expect(test('equal', '3.14')(look(3.14159, '3.14'))).toBe(true);
    expect(test('equal', '1000')(look(1000, '$1,000'))).toBe(true);
    expect(test('equal', 'true')(look(true, 'TRUE'))).toBe(true);
    expect(test('notEqual', 'apple')(look('pear'))).toBe(true);
    expect(test('notEqual', 'apple')(look(null))).toBe(true);
  });

  it('applies wildcards to text only', () => {
    expect(test('equal', 'ab*')(look('Abbey'))).toBe(true);
    expect(test('equal', '*ab*')(look('crab cake'))).toBe(true);
    expect(test('equal', '1*')(look(10))).toBe(false);
    expect(test('notEqual', '*ab*')(look('pear'))).toBe(true);
    expect(test('notEqual', '*ab*')(look(null))).toBe(true);
    expect(test('equal', '?')(look('x'))).toBe(true);
  });

  it('matches blank cells to an empty equals', () => {
    expect(test('equal', '')(look(null))).toBe(true);
    expect(test('equal', '')(look('a'))).toBe(false);
    expect(test('notEqual', '')(look('a'))).toBe(true);
  });

  it('combines two conditions with And or Or', () => {
    const range = {
      kind: 'custom' as const,
      and: true,
      conditions: [
        { operator: 'greaterThan' as const, value: '1' },
        { operator: 'lessThan' as const, value: '5' },
      ],
    };
    expect(customTest(range, 1900, 2026)(look(3))).toBe(true);
    expect(customTest(range, 1900, 2026)(look(6))).toBe(false);
    expect(customTest({ ...range, and: false }, 1900, 2026)(look(6))).toBe(true);
  });
});

describe('valuesTest', () => {
  const date = { year: 2024, month: 3, day: 9, hour: 10, minute: 30, second: 0, millisecond: 0 };

  it('matches shown text ignoring case, (Blanks) and ticked dates', () => {
    const test = valuesTest({
      kind: 'values',
      values: ['Apple', '1,000'],
      blank: false,
      dates: [{ grouping: 'month', year: 2024, month: 3 }],
    });
    expect(test(look('apple'))).toBe(true);
    expect(test(look(1000, '1,000'))).toBe(true);
    expect(test(look(1000, '1000'))).toBe(false);
    expect(test(look(null))).toBe(false);
    expect(test({ value: 1, text: '9-Mar', date })).toBe(true);
    expect(test({ value: 1, text: '9-Apr', date: { ...date, month: 4 } })).toBe(false);
    expect(test(look(cellError('#N/A'), '#N/A'))).toBe(false);
    expect(valuesTest({ kind: 'values', values: [], blank: true, dates: [] })(look(null))).toBe(
      true,
    );
  });

  it('reaches as far down the date tree as the group says', () => {
    expect(inDateGroup(date, { grouping: 'year', year: 2024 })).toBe(true);
    expect(inDateGroup(date, { grouping: 'day', year: 2024, month: 3, day: 9 })).toBe(true);
    expect(inDateGroup(date, { grouping: 'day', year: 2024, month: 3, day: 8 })).toBe(false);
    expect(inDateGroup(date, { grouping: 'hour', year: 2024, month: 3, day: 9, hour: 10 })).toBe(
      true,
    );
    expect(
      inDateGroup(date, { grouping: 'minute', year: 2024, month: 3, day: 9, hour: 10, minute: 31 }),
    ).toBe(false);
  });
});
