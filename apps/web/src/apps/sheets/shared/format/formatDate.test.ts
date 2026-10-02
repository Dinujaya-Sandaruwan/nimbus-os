import { describe, expect, it } from 'vitest';

import { formatValue } from './numberFormat';

const text = (value: number, code: string) => formatValue(value, code).text;

// Friday 2 October 2026.
const DAY = 46297;
const at = (hour: number, minute = 0, second = 0) => (hour * 3600 + minute * 60 + second) / 86400;

describe('date formats', () => {
  it.each<[number, string, string]>([
    [DAY, 'm/d/yyyy', '10/2/2026'],
    [DAY, 'mm/dd/yy', '10/02/26'],
    [DAY, 'd-mmm-yy', '2-Oct-26'],
    [DAY, 'd-mmm', '2-Oct'],
    [DAY, 'mmm-yy', 'Oct-26'],
    [DAY, 'dddd, mmmm d, yyyy', 'Friday, October 2, 2026'],
    [DAY, 'ddd mmmmm', 'Fri O'],
    [DAY, 'yyyy-mm-dd', '2026-10-02'],
    [DAY, 'YYYY-MM-DD', '2026-10-02'],
    [DAY, 'y', '26'],
    [DAY, 'yyy', '2026'],
    [DAY, 'e', '2026'],
    [DAY, 'mmmmmm', 'October'],
    [DAY, 'dddddd', 'Friday'],
    [DAY, 'yyyy"年"m"月"d"日"', '2026年10月2日'],
    [DAY, 'd.m.yyyy', '2.10.2026'],
    [DAY, '[$-409]d-mmm;@', '2-Oct'],
    [DAY, '[$-F800]dddd, mmmm dd, yyyy', 'Friday, October 2, 2026'],
    [DAY + 0.75, 'm/d/yyyy', '10/2/2026'],
    [DAY + 0.5625, 'm/d/yyyy h:mm', '10/2/2026 13:30'],
    [DAY + 0.5625, 'm/d/yy h:mm AM/PM', '10/2/26 1:30 PM'],
    [0, 'm/d/yyyy', '1/0/1900'],
    [0, 'dddd', 'Saturday'],
    [1, 'm/d/yyyy', '1/1/1900'],
    [1, 'dddd', 'Sunday'],
    [59, 'm/d/yyyy', '2/28/1900'],
    [60, 'm/d/yyyy', '2/29/1900'],
    [61, 'm/d/yyyy', '3/1/1900'],
    [61, 'dddd', 'Thursday'],
    [36526, 'm/d/yyyy', '1/1/2000'],
    [2958465, 'm/d/yyyy', '12/31/9999'],
  ])('%d through %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it('counts from 1904 when the workbook does', () => {
    expect(formatValue(0, 'm/d/yyyy', { dateSystem: 1904 }).text).toBe('1/1/1904');
    expect(formatValue(DAY - 1462, 'm/d/yyyy', { dateSystem: 1904 }).text).toBe('10/2/2026');
    expect(formatValue(0, 'dddd', { dateSystem: 1904 }).text).toBe('Friday');
  });

  it('shows # for dates Excel cannot show', () => {
    expect(formatValue(-1, 'm/d/yyyy')).toMatchObject({ text: '#', overflow: true });
    expect(formatValue(-0.5, 'h:mm')).toMatchObject({ overflow: true });
    expect(formatValue(2958466, 'm/d/yyyy')).toMatchObject({ overflow: true });
  });
});

describe('time formats', () => {
  it.each<[number, string, string]>([
    [0.5, 'h:mm', '12:00'],
    [0, 'h:mm', '0:00'],
    [at(9, 5), 'hh:mm', '09:05'],
    [at(9, 5), 'h:m', '9:5'],
    [at(9, 5, 7), 'h:mm:ss', '9:05:07'],
    [at(9, 5, 7), 'h:m:s', '9:5:7'],
    [0.5, 'h:mm AM/PM', '12:00 PM'],
    [0, 'h:mm AM/PM', '12:00 AM'],
    [0.75, 'h:mm:ss am/pm', '6:00:00 PM'],
    [0.25, 'h a/p', '6 a'],
    [0.75, 'hh:mm A/P', '06:00 P'],
    [at(23, 59), 'h:mm AM/PM', '11:59 PM'],
    [at(10, 29, 59.6), 'h:mm', '10:30'],
    [at(10, 29, 59.6), 'h:mm:ss', '10:30:00'],
    [at(10, 29, 59.6), 'h:mm:ss.0', '10:29:59.6'],
    [at(10, 29, 59.6), 'h:mm:ss.00', '10:29:59.60'],
    [at(10, 29, 59.6), 'h:mm:ss.000', '10:29:59.600'],
    [at(0, 1, 30.5), 'mm:ss', '01:31'],
    [at(0, 1, 30.5), 'mm:ss.0', '01:30.5'],
    [at(0, 1, 30.5), 'mmss.0', '0130.5'],
    [0.99999999, 'h:mm:ss', '0:00:00'],
    [0.99999999, 'm/d/yyyy h:mm:ss', '1/1/1900 0:00:00'],
    [at(13, 30), '[$-F400]h:mm:ss AM/PM', '1:30:00 PM'],
  ])('%d through %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it.each<[number, string, string]>([
    [1.5, '[h]:mm:ss', '36:00:00'],
    [1.5, '[h]:mm', '36:00'],
    [0.25, '[hh]', '06'],
    [1.5, '[mm]:ss', '2160:00'],
    [at(0, 0, 8.64), '[ss]', '09'],
    [at(0, 0, 8.64), '[s]', '9'],
    [at(0, 0, 8.64), '[ss].00', '08.64'],
    [at(100, 5, 7), '[h]:mm:ss', '100:05:07'],
    [0, '[h]:mm:ss', '0:00:00'],
  ])('%d through elapsed %j is %j', (value, code, expected) => {
    expect(text(value, code)).toBe(expected);
  });

  it('keeps the colour of a date section', () => {
    expect(formatValue(DAY, '[Blue]m/d/yyyy')).toEqual({
      text: '10/2/2026',
      align: 'right',
      color: '#0000FF',
    });
  });
});
