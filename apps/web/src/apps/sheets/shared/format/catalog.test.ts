import { describe, expect, it } from 'vitest';

import {
  accountingFormat,
  BUILTIN_FORMATS,
  buildFormat,
  builtinFormatCode,
  builtinFormatId,
  canonicalFormat,
  CURRENCY_SYMBOLS,
  CUSTOM_FORMATS,
  DATE_SAMPLE,
  detectFormat,
  type FormatChoice,
  FORMAT_TYPES,
} from './catalog';
import { isValidFormat } from './formatCode';
import { formatValue } from './numberFormat';

describe('built-in formats', () => {
  it('are all codes Excel accepts', () => {
    for (const code of Object.values(BUILTIN_FORMATS)) expect(isValidFormat(code)).toBe(true);
  });

  it.each<[number, string | undefined]>([
    [0, 'General'],
    [4, '#,##0.00'],
    [14, 'm/d/yyyy'],
    [22, 'm/d/yyyy h:mm'],
    [44, '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)'],
    [49, '@'],
    [27, 'm/d/yyyy'],
    [59, '0'],
    [23, 'General'],
    [164, undefined],
    [100, undefined],
  ])('names id %d as %j', (id, code) => {
    expect(builtinFormatCode(id)).toBe(code);
  });

  it('finds the id of a code', () => {
    expect(builtinFormatId('General')).toBe(0);
    expect(builtinFormatId('')).toBe(0);
    expect(builtinFormatId('0.00%')).toBe(10);
    expect(builtinFormatId('[h]:mm:ss')).toBe(46);
    expect(builtinFormatId('0.000')).toBeUndefined();
    for (const [id, code] of Object.entries(BUILTIN_FORMATS)) {
      expect(builtinFormatId(code)).toBe(Number(id));
    }
  });
});

describe('Format Cells categories', () => {
  it.each<[FormatChoice, string]>([
    [{ category: 'general' }, 'General'],
    [{ category: 'number', decimals: 2, thousands: false, negative: 0 }, '0.00'],
    [{ category: 'number', decimals: 0, thousands: true, negative: 0 }, '#,##0'],
    [{ category: 'number', decimals: 1, thousands: false, negative: 1 }, '0.0;[Red]0.0'],
    [{ category: 'number', decimals: 2, thousands: true, negative: 2 }, '#,##0.00_);(#,##0.00)'],
    [{ category: 'number', decimals: 0, thousands: false, negative: 3 }, '0_);[Red](0)'],
    [{ category: 'currency', decimals: 2, symbol: '$', negative: 0 }, '$#,##0.00'],
    [{ category: 'currency', decimals: 0, symbol: '$', negative: 3 }, '$#,##0_);[Red]($#,##0)'],
    [
      { category: 'currency', decimals: 2, symbol: '[$€-x-euro2] ', negative: 0 },
      '[$€-x-euro2] #,##0.00',
    ],
    [
      { category: 'accounting', decimals: 2, symbol: '$' },
      '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
    ],
    [
      { category: 'accounting', decimals: 0, symbol: '' },
      '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
    ],
    [{ category: 'percentage', decimals: 0 }, '0%'],
    [{ category: 'percentage', decimals: 3 }, '0.000%'],
    [{ category: 'scientific', decimals: 2 }, '0.00E+00'],
    [{ category: 'scientific', decimals: 0 }, '0E+00'],
    [{ category: 'text' }, '@'],
    [{ category: 'date', code: 'm/d/yy;@' }, 'm/d/yy;@'],
  ])('builds %j as %j', (choice, code) => {
    expect(buildFormat(choice)).toBe(code);
    expect(isValidFormat(code)).toBe(true);
  });

  it('reads back every format it builds', () => {
    const choices: FormatChoice[] = [
      { category: 'number', decimals: 3, thousands: true, negative: 3 },
      { category: 'currency', decimals: 1, symbol: '[$£-809]', negative: 2 },
      { category: 'accounting', decimals: 4, symbol: '$' },
      { category: 'percentage', decimals: 30 },
      { category: 'scientific', decimals: 5 },
      { category: 'text' },
      { category: 'general' },
    ];
    for (const choice of choices) expect(detectFormat(buildFormat(choice))).toEqual(choice);
    for (const category of ['date', 'time', 'fraction', 'special'] as const) {
      for (const { code } of FORMAT_TYPES[category]) {
        expect(detectFormat(code).category).toBe(
          category === 'time' && code.includes('m/d') ? 'date' : category,
        );
      }
    }
  });

  it.each<[string, Partial<FormatChoice>]>([
    ['0.00', { category: 'number', decimals: 2, thousands: false, negative: 0 }],
    ['#,##0.00_);[Red](#,##0.00)', { category: 'number', negative: 3, thousands: true }],
    ['"$"#,##0_);\\("$"#,##0\\)', { category: 'currency', symbol: '$', negative: 2 }],
    ['\\$#,##0.00', { category: 'currency', decimals: 2 }],
    ['$#,##0.00;[Color3]$#,##0.00', { category: 'currency', negative: 1 }],
    ['_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)', { category: 'accounting', symbol: '' }],
    [
      '_("$"* #,##0_);_("$"* \\(#,##0\\);_("$"* "-"_);_(@_)',
      { category: 'accounting', decimals: 0 },
    ],
    ['m/d/yyyy', { category: 'date', code: 'm/d/yyyy' }],
    ['d-mmm', { category: 'date', code: '[$-409]d-mmm;@' }],
    ['[$-F800]dddd, mmmm dd, yyyy', { category: 'date' }],
    ['h:mm AM/PM', { category: 'time', code: '[$-409]h:mm AM/PM;@' }],
    ['[h]:mm:ss', { category: 'time' }],
    ['# ??/16', { category: 'fraction' }],
    ['000-00-0000', { category: 'special' }],
    ['0%', { category: 'percentage', decimals: 0 }],
    ['##0.0E+0', { category: 'custom', code: '##0.0E+0' }],
    ['0.0 "kg"', { category: 'custom' }],
    ['nonsense', { category: 'custom', code: 'nonsense' }],
  ])('detects %j', (code, choice) => {
    expect(detectFormat(code)).toMatchObject(choice);
  });

  it('labels each type with how it shows the sample moment', () => {
    for (const category of ['date', 'time'] as const) {
      for (const { code, label } of FORMAT_TYPES[category]) {
        // Elapsed time counts from serial 0, so its label is made up.
        if (code.startsWith('[h]')) continue;
        expect(formatValue(DATE_SAMPLE, code).text).toBe(label.replace('*', ''));
      }
    }
  });

  it('lists custom codes Excel accepts', () => {
    for (const code of CUSTOM_FORMATS) expect(isValidFormat(code)).toBe(true);
    for (const { code } of CURRENCY_SYMBOLS)
      expect(isValidFormat(accountingFormat(2, code))).toBe(true);
  });

  it('canonicalises codes that show alike', () => {
    expect(canonicalFormat('"$"0')).toBe(canonicalFormat('\\$0'));
    expect(canonicalFormat('$0')).toBe(canonicalFormat('"$"0'));
    expect(canonicalFormat('[Red]0')).toBe(canonicalFormat('[color3]0'));
    expect(canonicalFormat('[$-409]d-mmm;@')).toBe(canonicalFormat('d-mmm'));
    expect(canonicalFormat('0.0')).not.toBe(canonicalFormat('0.00'));
    expect(canonicalFormat('"a')).toBeUndefined();
  });
});
