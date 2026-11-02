import { describe, expect, it } from 'vitest';

import { bestFraction } from './formatNumber';
import { formatValue } from './numberFormat';

const text = (value: number | string, code: string) => formatValue(value, code).text;

const ACCOUNTING = '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)';

describe('number formats', () => {
  it.each<[number, string, string]>([
    [1234.567, '0', '1235'],
    [1234.567, '0.00', '1234.57'],
    [1234.567, '#,##0.00', '1,234.57'],
    [1234567.891, '#,##0', '1,234,568'],
    [-1234567.891, '#,##0.00', '-1,234,567.89'],
    [1.005, '0.00', '1.01'],
    [2.675, '0.00', '2.68'],
    [0.5, '0', '1'],
    [-0.5, '0', '-1'],
    [2.5, '0', '3'],
    [-0.001, '0.00', '-0.00'],
    [0, '0.00', '0.00'],
    [0, '#', ''],
    [0, '#.##', '.'],
    [0.5, '#.##', '.5'],
    [1, '0.##', '1.'],
    [1.5, '0.0#', '1.5'],
    [1.25, '0.0#', '1.25'],
    [0.5, '.00', '.50'],
    [12.5, '.00', '12.50'],
    [5, '000', '005'],
    [12345, '000', '12345'],
    [1.5, '??.??', ' 1.5 '],
    [12, '#,###', '12'],
    [1234, '#,###', '1,234'],
    [1234, '#,', '1'],
    [1234567, '#,##0,,"M"', '1M'],
    [1500000, '0.0,,', '1.5'],
    [123456, '0,', '123'],
    [0.256, '0%', '26%'],
    [0.256, '0.0%', '25.6%'],
    [-0.256, '0%', '-26%'],
    [0.01, '0%%', '100%%'],
    [5551234, '###-####', '555-1234'],
    [5551234567, '(###) ###-####', '(555) 123-4567'],
    [123456789, '000-00-0000', '123-45-6789'],
    [12345, '00000-0000', '00001-2345'],
    [1234, '"$"#,##0', '$1,234'],
    [1234, '\\$0', '$1234'],
    [7, '0 "items"', '7 items'],
    [7, '0 £', '7 £'],
    [1234.5, '[$€-x-euro2] #,##0.00', '€ 1,234.50'],
    [1234.5, '[$-409]0.0', '1234.5'],
    [1234, '0.0E+00', '1.2E+03'],
  ])('%d through %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it.each<[number, string, string]>([
    [12345, '0.00E+00', '1.23E+04'],
    [0.000123, '0.00E+00', '1.23E-04'],
    [0.000123, '0.00E-00', '1.23E-04'],
    [12345, '0.00E-00', '1.23E04'],
    [9.999, '0.00E+00', '1.00E+01'],
    [0, '0.00E+00', '0.00E+00'],
    [-12345, '0.00E+00', '-1.23E+04'],
    [12345, '##0.0E+0', '12.3E+3'],
    [123456, '##0.0E+0', '123.5E+3'],
    [1234567, '##0.0E+0', '1.2E+6'],
    [0.001234, '##0.0E+0', '1.2E-3'],
    [12345, '00.00E+00', '12.35E+03'],
    [1.5e100, '0.0E+0', '1.5E+100'],
    [12345, '0E+0', '1E+4'],
    [12345, '0.0e+00', '1.2e+04'],
  ])('%d in scientific %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it.each<[number, string, string]>([
    [0.5, '# ?/?', ' 1/2'],
    [1.5, '# ?/?', '1 1/2'],
    [2, '# ?/?', '2    '],
    [0, '# ?/?', '0    '],
    [1.5, '?/?', '3/2'],
    [-1.5, '# ?/?', '-1 1/2'],
    [Math.PI, '# ?/?', '3 1/7'],
    [Math.PI, '# ??/??', '3 14/99'],
    [Math.PI, '# ???/???', '3  16/113'],
    [0.3, '# ?/8', ' 2/8'],
    [0.3, '# ??/16', '  5/16'],
    [0.75, '# ?/4', ' 3/4'],
    [0.99, '# ?/4', '1    '],
    [0.333, '# ?/10', ' 3/10'],
    [0.25, '# ??/100', ' 25/100'],
    [0.1, '0 ?/?', '0 1/9'],
    [5.25, '?/?', '21/4'],
  ])('%d as a fraction %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it('finds the nearest fraction', () => {
    expect(bestFraction(0.5, 9)).toEqual([1, 2]);
    expect(bestFraction(Math.PI - 3, 9)).toEqual([1, 7]);
    expect(bestFraction(Math.PI - 3, 99)).toEqual([14, 99]);
    expect(bestFraction(0.333, 9)).toEqual([1, 3]);
    expect(bestFraction(0, 9)).toEqual([0, 1]);
  });

  it.each<[number, string, string]>([
    [5, '0;-0', '5'],
    [-5, '0;-0', '-5'],
    [-5, '0;(0)', '(5)'],
    [-5, '0;0', '5'],
    [0, '0;-0;"zero"', 'zero'],
    [-0.4, '0;-0;"zero"', '-0'],
    [5, '0;-0;;@', '5'],
    [0, '0;-0;;@', ''],
    [-5, '0;;', ''],
    [150, '[>100]"big";"small"', 'big'],
    [50, '[>100]"big";"small"', 'small'],
    [-50, '[>100]"big";0', '50'],
    [150, '[>100]0;[<-100]0;"mid "0', '150'],
    [-150, '[>100]0;[<-100]0;"mid "0', '150'],
    [-5, '[>100]0;[<-100]0;"mid "0', '-mid 5'],
    [-5, '[>=0]0;0', '5'],
    [5551234, '[<=9999999]###-####;(###) ###-####', '555-1234'],
    [5551234567, '[<=9999999]###-####;(###) ###-####', '(555) 123-4567'],
    [5, '[=5]"five";0', 'five'],
    [5, '[<>5]0;"five"', 'five'],
  ])('%d through the sections of %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it('shows # when no conditional section takes the number', () => {
    expect(formatValue(5, '[>100]0;[<-100]0')).toMatchObject({ text: '#', overflow: true });
  });

  it('colours sections', () => {
    expect(formatValue(-5, '0;[Red]-0')).toEqual({ text: '-5', align: 'right', color: '#FF0000' });
    expect(formatValue(5, '[Blue]0;[Red]-0')).toMatchObject({ color: '#0000FF' });
    expect(formatValue(5, '[Color10]0')).toMatchObject({ color: '#008000' });
    expect(formatValue(5, '0')).not.toHaveProperty('color');
    expect(formatValue('x', '0;0;0;[Magenta]@')).toMatchObject({ text: 'x', color: '#FF00FF' });
  });

  it('pads and fills', () => {
    expect(formatValue(1234.5, ACCOUNTING)).toEqual({
      text: ' $ 1,234.50 ',
      align: 'right',
      fill: { at: 2, char: ' ' },
      pads: [
        { at: 0, char: '(' },
        { at: 11, char: ')' },
      ],
    });
    expect(text(-1234.5, ACCOUNTING)).toBe(' $ (1,234.50)');
    expect(text(0, ACCOUNTING)).toBe(' $ -   ');
    expect(text('abc', ACCOUNTING)).toBe(' abc ');
    expect(formatValue(5, '0*-')).toMatchObject({ text: '5-', fill: { at: 1, char: '-' } });
    // Only the first fill counts.
    expect(formatValue(5, '*-0*=')).toMatchObject({ text: '-5', fill: { at: 0, char: '-' } });
    expect(formatValue(5, '0_)')).toMatchObject({ text: '5 ', pads: [{ at: 1, char: ')' }] });
  });
});

describe('General and other values', () => {
  it.each<[number, string, string]>([
    [0, 'General', '0'],
    [1234.5, 'General', '1234.5'],
    [-1234.5, 'General', '-1234.5'],
    [1 / 3, 'General', '0.333333333'],
    [123456789012, 'General', '1.23457E+11'],
    [0.5, '0.0;General', '0.5'],
    [-0.5, '0.0;General', '0.5'],
    [5, 'General" kg"', '5 kg'],
    [0.25, 'General%', '25%'],
    [5, '', '5'],
    [5, 'nonsense', '5'],
    [5, '"a', '5'],
    [5, '@', '5'],
  ])('%d through %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it('narrows General to the cell width', () => {
    expect(formatValue(1234.5678, 'General', { width: 6 }).text).toBe('1234.6');
    expect(formatValue(-1234.5678, 'General', { width: 6 }).text).toBe('-1235');
    expect(formatValue(123456789, 'General', { width: 4 })).toMatchObject({ overflow: true });
    expect(formatValue(Math.PI, 'General', { width: 20 }).text).toBe('3.14159265358979');
  });

  it.each<[string, string, string]>([
    ['abc', 'General', 'abc'],
    ['abc', '0.00', 'abc'],
    ['abc', '@', 'abc'],
    ['abc', '"Name: "@', 'Name: abc'],
    ['abc', '0;0;0;"<"@">"', '<abc>'],
    ['abc', '0;0;0;"fixed"', 'fixed'],
    ['abc', '0;0;0;@ @', 'abc abc'],
    ['', '"x"@', 'x'],
  ])('text %j through %j is %j', (value, code, expected) => {
    expect(formatValue(value, code)).toMatchObject({ text: expected, align: 'left' });
  });

  it('shows blanks, logicals and errors', () => {
    expect(formatValue(null, '0.00')).toEqual({ text: '', align: 'left' });
    expect(formatValue(true, '0.00')).toEqual({ text: 'TRUE', align: 'center' });
    expect(formatValue(false, '@')).toEqual({ text: 'FALSE', align: 'center' });
    expect(formatValue({ error: '#DIV/0!' }, '0.00')).toEqual({
      text: '#DIV/0!',
      align: 'center',
    });
  });
});
