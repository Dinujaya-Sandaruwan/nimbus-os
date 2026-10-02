import { describe, expect, it } from 'vitest';

import type { CellValue } from '../model/values';
import { isValidFormat } from './formatCode';
import {
  ACCOUNTING_STYLE,
  changeDecimals,
  COMMA_STYLE,
  NUMBER_FORMAT_MENU,
  PERCENT_STYLE,
} from './numberGroup';
import { formatValue } from './numberFormat';

describe('Number group', () => {
  it('lists the Number Format entries Excel does', () => {
    expect(NUMBER_FORMAT_MENU.map((entry) => entry.label)).toEqual([
      'General',
      'Number',
      'Currency',
      'Accounting',
      'Short Date',
      'Long Date',
      'Time',
      'Percentage',
      'Fraction',
      'Scientific',
      'Text',
    ]);
    const shown = NUMBER_FORMAT_MENU.map((entry) => formatValue(46297.5625, entry.code).text);
    expect(shown).toEqual([
      '46297.5625',
      '46297.56',
      '$46,297.56',
      ' $ 46,297.56 ',
      '10/2/2026',
      'Friday, October 2, 2026',
      '1:30:00 PM',
      '4629756.25%',
      '46297 5/9',
      '4.63E+04',
      '46297.5625',
    ]);
  });

  it('has the style buttons Excel has', () => {
    expect(ACCOUNTING_STYLE).toBe('_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)');
    expect(COMMA_STYLE).toBe('_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)');
    expect(PERCENT_STYLE).toBe('0%');
    expect(formatValue(1234.5, COMMA_STYLE).text).toBe('  1,234.50 ');
    expect(formatValue(0.256, PERCENT_STYLE).text).toBe('26%');
  });

  it.each<[string, 1 | -1, CellValue | undefined, string]>([
    ['General', 1, 1.5, '0.00'],
    ['General', -1, 1.5, '0'],
    ['General', 1, 5, '0.0'],
    ['General', -1, 5, 'General'],
    ['General', 1, -1.25, '0.000'],
    ['General', 1, 1 / 3, '0.0000000000'],
    ['General', 1, 123456789012, '0.000000E+00'],
    ['General', -1, 123456789012, '0.0000E+00'],
    ['General', 1, 'abc', '0.0'],
    ['General', 1, undefined, '0.0'],
    ['', 1, 2.5, '0.00'],
    ['0', 1, 5, '0.0'],
    ['0', -1, 5, '0'],
    ['0.00', -1, 5, '0.0'],
    ['0.0', -1, 5, '0'],
    ['#,##0', 1, 5, '#,##0.0'],
    ['#,##0.00_);[Red](#,##0.00)', 1, 5, '#,##0.000_);[Red](#,##0.000)'],
    ['$#,##0.00', -1, 5, '$#,##0.0'],
    ['"$"#,##0_);\\("$"#,##0\\)', 1, 5, '$#,##0.0_);($#,##0.0)'],
    ['0%', 1, 5, '0.0%'],
    ['0.00%', -1, 5, '0.0%'],
    ['0.00E+00', -1, 5, '0.0E+00'],
    ['0E+00', 1, 5, '0.0E+00'],
    [ACCOUNTING_STYLE, 1, 5, '_($* #,##0.000_);_($* (#,##0.000);_($* "-"???_);_(@_)'],
    [COMMA_STYLE, -1, 5, '_(* #,##0.0_);_(* (#,##0.0);_(* "-"?_);_(@_)'],
    [
      '_(* #,##0.0_);_(* (#,##0.0);_(* "-"?_);_(@_)',
      -1,
      5,
      '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
    ],
    ['0.0 "kg"', 1, 5, '0.00 "kg"'],
    ['0.0 "kg"', -1, 5, '0 "kg"'],
    ['"Total: "0', 1, 5, '"Total: "0.0'],
    ['#,##0,,"M"', 1, 5, '#,##0.0,,"M"'],
    ['##0.0E+0', 1, 5, '##0.00E+0'],
    ['0.0;-0.0;"zero"', 1, 5, '0.00;-0.00;"zero"'],
    ['[Blue]0.0;[Red]-0.0', -1, 5, '[Blue]0;[Red]-0'],
    ['m/d/yyyy', 1, 5, 'm/d/yyyy'],
    ['[$-F800]dddd, mmmm dd, yyyy', 1, 5, '[$-F800]dddd, mmmm dd, yyyy'],
    ['@', 1, 5, '@'],
    ['# ?/?', 1, 5, '# ?/?'],
    ['0.000000000000000000000000000000', 1, 5, '0.000000000000000000000000000000'],
  ])('changes %j by %d (showing %j) to %j', (code, delta, sample, expected) => {
    const changed = changeDecimals(code, delta, sample);
    expect(changed).toBe(expected);
    expect(isValidFormat(changed)).toBe(true);
  });
});
