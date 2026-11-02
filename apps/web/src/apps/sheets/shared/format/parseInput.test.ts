import { describe, expect, it } from 'vitest';

import { cellError } from '../model/values';
import { type ParsedInput, parseInput, type ParseInputOptions, readNumberText } from './parseInput';

const today = { year: 2026 };
const parse = (text: string, options: ParseInputOptions = {}) =>
  parseInput(text, { today, ...options });

// 14 March 2026 and 2012.
const MAR_14_2026 = 46095;
const MAR_14_2012 = 40982;

describe('typed input', () => {
  it.each<[string, ParsedInput]>([
    ['', { value: null }],
    ['hello', { value: 'hello' }],
    ['  hello ', { value: '  hello ' }],
    ["'123", { value: '123' }],
    ["'=A1", { value: '=A1' }],
    ['=SUM(A1:A3)', { formula: '=SUM(A1:A3)' }],
    ['=', { formula: '=' }],
    ['+A1', { formula: '=+A1' }],
    ['-A1*2', { formula: '=-A1*2' }],
    ['-', { value: '-' }],
    ['+', { value: '+' }],
    ['TRUE', { value: true }],
    ['false', { value: false }],
    ['True ', { value: true }],
    ['#N/A', { value: cellError('#N/A') }],
    ['#div/0!', { value: cellError('#DIV/0!') }],
    ['#nope', { value: '#nope' }],
  ])('reads %j', (text, expected) => {
    expect(parse(text)).toEqual(expected);
  });

  it.each<[string, number, string | undefined]>([
    ['123', 123, undefined],
    [' 123 ', 123, undefined],
    ['-123.45', -123.45, undefined],
    ['+5', 5, undefined],
    ['.5', 0.5, undefined],
    ['5.', 5, undefined],
    ['007', 7, undefined],
    ['-0', 0, undefined],
    ['(100)', -100, undefined],
    ['(1.5)', -1.5, undefined],
    ['1,234', 1234, '#,##0'],
    ['1,234.5', 1234.5, '#,##0.00'],
    ['-1,234,567', -1234567, '#,##0'],
    ['5%', 0.05, '0%'],
    ['12.5%', 0.125, '0.00%'],
    ['-5%', -0.05, '0%'],
    ['$5', 5, '$#,##0'],
    ['$1,234.50', 1234.5, '$#,##0.00'],
    ['-$5', -5, '$#,##0'],
    ['$-5', -5, '$#,##0'],
    ['($5)', -5, '$#,##0_);($#,##0)'],
    ['($5.25)', -5.25, '$#,##0.00_);($#,##0.00)'],
    ['1E5', 100000, '0.00E+00'],
    ['1.5e-3', 0.0015, '0.00E+00'],
    ['1 1/2', 1.5, '# ?/?'],
    ['0 3/4', 0.75, '# ?/?'],
    ['-2 1/4', -2.25, '# ?/?'],
    ['1 12/25', 1.48, '# ??/??'],
    ['12345678901234567890', 12345678901234500000, undefined],
    ['0.1234567890123456789', 0.123456789012345, undefined],
    ['123456789.123456789', 123456789.123456, undefined],
  ])('reads %j as the number %d with format %j', (text, value, format) => {
    expect(parse(text)).toEqual(format === undefined ? { value } : { value, format });
  });

  it.each([
    '1,23',
    '12,34',
    '1,2345',
    '(5',
    '5)',
    '-(5)',
    '+-5',
    '$5%',
    '5 %',
    '1 1/0',
    '1e',
    '1.2.3',
    '1E999',
    '- 5',
  ])('keeps %j as text', (text) => {
    const parsed = parse(text);
    expect('formula' in parsed || typeof parsed.value === 'string').toBe(true);
  });
});

describe('typed dates and times', () => {
  it.each<[string, number, string]>([
    ['3/14/2012', MAR_14_2012, 'm/d/yyyy'],
    ['3/14/12', MAR_14_2012, 'm/d/yyyy'],
    ['3-14-2012', MAR_14_2012, 'm/d/yyyy'],
    ['03/14/2012', MAR_14_2012, 'm/d/yyyy'],
    ['2012-03-14', MAR_14_2012, 'm/d/yyyy'],
    ['2012/3/14', MAR_14_2012, 'm/d/yyyy'],
    ['1/1/29', 47119, 'm/d/yyyy'],
    ['1/1/30', 10959, 'm/d/yyyy'],
    ['2/29/1900', 60, 'm/d/yyyy'],
    ['3/14', MAR_14_2026, 'd-mmm'],
    ['1/2', 46024, 'd-mmm'],
    ['3/2012', 40969, 'mmm-yy'],
    ['3/45', 16497, 'mmm-yy'],
    ['14-Mar', MAR_14_2026, 'd-mmm'],
    ['14 mar', MAR_14_2026, 'd-mmm'],
    ['14-Mar-12', MAR_14_2012, 'd-mmm-yy'],
    ['14 March 2012', MAR_14_2012, 'd-mmm-yy'],
    ['Mar 14', MAR_14_2026, 'd-mmm'],
    ['March 14, 2012', MAR_14_2012, 'd-mmm-yy'],
    ['Sept 1, 2012', 41153, 'd-mmm-yy'],
    ['Mar-12', 46093, 'd-mmm'],
    ['Mar-45', 16497, 'mmm-yy'],
    ['Mar 2012', 40969, 'mmm-yy'],
    ['13:30', 0.5625, 'h:mm'],
    ['1:30 PM', 0.5625, 'h:mm AM/PM'],
    ['1:30pm', 0.5625, 'h:mm AM/PM'],
    ['12:00 AM', 0, 'h:mm AM/PM'],
    ['12:00 pm', 0.5, 'h:mm AM/PM'],
    ['3 PM', 0.625, 'h:mm AM/PM'],
    ['3 p', 0.625, 'h:mm AM/PM'],
    ['13:30:36', 0.5629166666666666, 'h:mm:ss'],
    ['1:30:36 AM', 0.06291666666666666, 'h:mm:ss AM/PM'],
    ['30:15.5', 1815.5 / 86400, 'mm:ss.0'],
    ['25:30', 1.0625, '[h]:mm:ss'],
    ['3/14/2012 13:30', MAR_14_2012 + 0.5625, 'm/d/yyyy h:mm'],
    ['3/14/2012 1:30 PM', MAR_14_2012 + 0.5625, 'm/d/yyyy h:mm'],
    ['Mar 14 1:30 pm', MAR_14_2026 + 0.5625, 'm/d/yyyy h:mm'],
  ])('reads %j as %d with format %j', (text, value, format) => {
    const parsed = parse(text);
    expect(parsed).toMatchObject({ format });
    expect('value' in parsed && parsed.value).toBeCloseTo(value, 12);
  });

  it.each([
    '2/29/2026',
    '13/1/2026',
    '0/5/2026',
    '1/1/1899',
    '1/1/123',
    '14-Foo',
    'May be',
    'Mar',
    '13:60',
    '1:30:60',
    '13:30 PM',
    '3/14/2012 25:00',
    '12:',
  ])('keeps %j as text', (text) => {
    expect(parse(text)).toEqual({ value: text });
  });

  it('counts from 1904 when the workbook does', () => {
    expect(parse('3/14/2012', { dateSystem: 1904 })).toEqual({
      value: MAR_14_2012 - 1462,
      format: 'm/d/yyyy',
    });
  });

  it("takes today's year from the clock without one", () => {
    const parsed = parseInput('3/14');
    const year = new Date().getFullYear();
    expect(parsed).toMatchObject({ format: 'd-mmm' });
    expect('value' in parsed && parsed.value).toBeGreaterThan(year === 2026 ? 46000 : 0);
  });
});

describe('typing into a formatted cell', () => {
  it.each<[string, string, ParsedInput]>([
    ['@', '=A1', { value: '=A1' }],
    ['@', '123', { value: '123' }],
    ['@', '3/14', { value: '3/14' }],
    ['m/d/yyyy', '5', { value: 5 }],
    ['m/d/yyyy', '3/14/2012', { value: MAR_14_2012 }],
    ['dddd', '3/14/2012', { value: MAR_14_2012 }],
    ['m/d/yyyy', '13:30', { value: 0.5625, format: 'h:mm' }],
    ['m/d/yyyy h:mm', '13:30', { value: 0.5625 }],
    ['h:mm', '3/14/2012', { value: MAR_14_2012, format: 'm/d/yyyy' }],
    ['0.00', '1,234', { value: 1234 }],
    ['0.00', '$5', { value: 5 }],
    ['0.00', '5%', { value: 0.05, format: '0%' }],
    ['$#,##0.00', '5%', { value: 0.05, format: '0%' }],
    ['0.00%', '5%', { value: 0.05 }],
    ['0.00%', '5', { value: 0.05 }],
    ['0%', '0.5', { value: 0.5 }],
    ['0%', '-20', { value: -0.2 }],
    ['0%', '0', { value: 0 }],
    ['General', '1,234', { value: 1234, format: '#,##0' }],
    ['', '1,234', { value: 1234, format: '#,##0' }],
    ['0.0;General', '5%', { value: 0.05, format: '0%' }],
    ['#,##0', '1,234', { value: 1234 }],
    ['0.00', 'TRUE', { value: true }],
    ['0.00', '=1+1', { formula: '=1+1' }],
  ])('in a %j cell reads %j', (format, text, expected) => {
    expect(parse(text, { format })).toEqual(expected);
  });
});

describe('readNumberText', () => {
  it('reads what VALUE reads: numbers, percentages, currency, fractions, dates and times', () => {
    const today = { year: 2012 };
    expect(readNumberText(' 1,234.5 ')).toBe(1234.5);
    expect(readNumberText('12%')).toBe(0.12);
    expect(readNumberText('($5.25)')).toBe(-5.25);
    expect(readNumberText('1 1/2')).toBe(1.5);
    expect(readNumberText('3/14/2012')).toBe(MAR_14_2012);
    expect(readNumberText('3/14', 1900, today)).toBe(MAR_14_2012);
    expect(readNumberText('3/14/2012', 1904)).toBe(MAR_14_2012 - 1462);
    expect(readNumberText('6:00 PM')).toBe(0.75);
    expect(readNumberText('3/14/2012 12:00')).toBe(MAR_14_2012 + 0.5);
    for (const text of ['', ' ', 'TRUE', '#N/A', 'abc', '1 2', '2/30/2012'])
      expect(readNumberText(text)).toBeUndefined();
  });
});
