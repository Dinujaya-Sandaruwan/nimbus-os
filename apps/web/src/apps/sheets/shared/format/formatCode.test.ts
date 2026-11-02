import { describe, expect, it } from 'vitest';

import { compileFormat, FormatCodeError, formatKind, isValidFormat } from './formatCode';

function dateParts(code: string): string[] {
  return compileFormat(code).sections[0]!.tokens.flatMap((token) =>
    token.kind === 'date' ? [token.part] : token.kind === 'elapsed' ? [`[${token.unit}]`] : [],
  );
}

describe('format codes', () => {
  it.each([
    '',
    'General',
    'general',
    '0',
    '0.00',
    '#,##0',
    '#,##0.00_);[Red](#,##0.00)',
    '0%',
    '0.00E+00',
    '##0.0E+0',
    '# ?/?',
    '# ??/100',
    'm/d/yyyy',
    'd-mmm-yy',
    '[h]:mm:ss',
    'mmss.0',
    'yyyy-mm-dd hh:mm:ss.000',
    'h:mm AM/PM',
    'h:mm a/p',
    '"text"',
    '@',
    '"Name: "@',
    '[Red]0;[Blue]-0',
    '[>100]0;0',
    '[<=-5.5]0;[>=1e3]0;0',
    '0;-0;0;@',
    '0;;;',
    '[$€-x-euro2] #,##0.00',
    '[$-409]d-mmm;@',
    '[$-F800]dddd, mmmm dd, yyyy',
    '_($* #,##0.00_);_($* (#,##0.00);_($* "-"??_);_(@_)',
    '\\a0',
    '[Color56]0',
    '[DBNum1]0',
    '0 £',
    "$-+/():!^&'~{}<>= 0",
  ])('accepts %j', (code) => {
    expect(isValidFormat(code)).toBe(true);
  });

  it.each([
    '"abc',
    '0;0;0;0;0',
    '[Purple]0',
    '[Color57]0',
    '[h',
    '0x',
    'abc',
    'Gen',
    '\\',
    '0_',
    '0*',
    '0E+',
    '@;0',
    '@0',
    'yyyy0',
    'mm.00',
    'ss.0000',
    'd/m/y;0.0E+0;0;0.00',
    '0;0;0;[>1]@',
    '0|',
  ])('refuses %j', (code) => {
    expect(isValidFormat(code)).toBe(false);
    expect(() => compileFormat(code)).toThrow(FormatCodeError);
  });

  it('splits numbers from the text section', () => {
    expect(compileFormat('0;-0').numbers).toHaveLength(2);
    expect(compileFormat('0;-0').text).toBeUndefined();
    expect(compileFormat('0;-0;0;"x"').text?.kind).toBe('number');
    expect(compileFormat('0.00;@').numbers).toHaveLength(1);
    expect(compileFormat('@').numbers).toHaveLength(0);
  });

  it('reads colours and conditions', () => {
    const [first, second] = compileFormat('[Red][>=100]0;[color 10][<-5]0').sections;
    expect(first).toMatchObject({ color: '#FF0000', condition: { op: '>=', value: 100 } });
    expect(second).toMatchObject({ color: '#008000', condition: { op: '<', value: -5 } });
  });

  it('tells grouping commas from scaling ones', () => {
    expect(compileFormat('#,##0').sections[0]).toMatchObject({ grouping: true, scale: 0 });
    expect(compileFormat('#,##0,,"M"').sections[0]).toMatchObject({ grouping: true, scale: 2 });
    expect(compileFormat('0.0,').sections[0]).toMatchObject({ grouping: false, scale: 1 });
    expect(compileFormat('0", "0').sections[0]).toMatchObject({ grouping: false, scale: 0 });
    expect(compileFormat('0%%').sections[0]).toMatchObject({ percent: 2 });
  });

  it('tells minutes from months', () => {
    expect(dateParts('h:mm')).toEqual(['hour', 'minute2']);
    expect(dateParts('mm:ss')).toEqual(['minute2', 'second2']);
    expect(dateParts('[h]:mm:ss')).toEqual(['[h]', 'minute2', 'second2']);
    expect(dateParts('m/d/yy')).toEqual(['month', 'day', 'y2']);
    expect(dateParts('yyyy-mm-dd hh:mm')).toEqual(['y4', 'month2', 'day2', 'hour2', 'minute2']);
    expect(dateParts('mmm mmmm mmmmm dddd ddd')).toEqual([
      'monthShort',
      'monthLong',
      'monthLetter',
      'dayLong',
      'dayShort',
    ]);
    expect(dateParts('H:MM')).toEqual(['hour', 'minute2']);
  });

  it('notes fractional seconds and fixed denominators', () => {
    expect(compileFormat('mm:ss.00').sections[0]).toMatchObject({
      subsecond: 2,
      time: true,
      date: false,
    });
    expect(compileFormat('d-mmm').sections[0]).toMatchObject({ time: false, date: true });
    const eighths = compileFormat('# ?/8').sections[0]!;
    expect(eighths.fraction).toBe(true);
    expect(eighths.tokens.find((token) => token.kind === 'denominator')).toMatchObject({
      value: 8,
    });
    expect(compileFormat('# ??/100').sections[0]!.tokens.at(-1)).toMatchObject({ value: 100 });
  });

  it('names what a format shows', () => {
    expect(formatKind('General')).toBe('general');
    expect(formatKind('0.00')).toBe('number');
    expect(formatKind('m/d/yyyy')).toBe('date');
    expect(formatKind('[$-409]h:mm AM/PM;@')).toBe('date');
    expect(formatKind('@')).toBe('text');
    expect(formatKind('nonsense')).toBe('general');
  });
});
