import { describe, expect, it } from 'vitest';

import { dateToSerial } from '../../shared/format/dates';

import { convertField, DEFAULT_NUMBER_SETTINGS, readOrderedDate } from './convert';

const general = { kind: 'general' } as const;

describe('convertField', () => {
  it('reads General fields as typing would', () => {
    expect(convertField('42', general)).toEqual({ input: 42 });
    expect(convertField('1,234.5', general)).toEqual({ input: 1234.5, format: '#,##0.00' });
    expect(convertField('TRUE', general)).toEqual({ input: true });
    expect(convertField('Rome', general)).toEqual({ input: 'Rome' });
    expect(convertField(' Rome', general)).toEqual({ input: ' Rome' });
    expect(convertField('', general)).toEqual({ input: null });
    expect(convertField('=1+2', general)).toEqual({ input: { formula: '=1+2' } });
  });

  it('reads General dates and gives them a date format', () => {
    const field = convertField('3/14/2024', general);
    expect(field.input).toBe(dateToSerial(2024, 3, 14));
    expect(field.format).toBeDefined();
  });

  it('reads a trailing minus as a negative number', () => {
    expect(convertField('12-', general)).toEqual({ input: -12 });
    expect(
      convertField('12-', general, {
        numbers: { ...DEFAULT_NUMBER_SETTINGS, trailingMinus: false },
      }),
    ).toEqual({ input: '12-' });
  });

  it('reads numbers with the Advanced separators', () => {
    const european = { decimal: ',', thousands: '.', trailingMinus: true };
    expect(convertField('1.234,5', general, { numbers: european }).input).toBe(1234.5);
    expect(convertField('3,25', general, { numbers: european }).input).toBe(3.25);
    expect(convertField('Main St. 4', general, { numbers: european }).input).toBe('Main St. 4');
  });

  it('keeps Text fields as text formatted @', () => {
    expect(convertField('00123', { kind: 'text' })).toEqual({ input: '00123', format: '@' });
  });

  it('reads Date fields in their order, leaving other text alone', () => {
    const dmy = { kind: 'date', order: 'DMY' } as const;
    expect(convertField('14/03/2024', dmy)).toEqual({
      input: dateToSerial(2024, 3, 14),
      format: 'm/d/yyyy',
    });
    expect(convertField('not a date', dmy)).toEqual({ input: 'not a date' });
  });
});

describe('readOrderedDate', () => {
  it('reads each order', () => {
    const serial = dateToSerial(2024, 3, 14);
    expect(readOrderedDate('3/14/2024', 'MDY')).toBe(serial);
    expect(readOrderedDate('14.03.2024', 'DMY')).toBe(serial);
    expect(readOrderedDate('2024-03-14', 'YMD')).toBe(serial);
    expect(readOrderedDate('03 2024 14', 'MYD')).toBe(serial);
    expect(readOrderedDate('14-2024-3', 'DYM')).toBe(serial);
    expect(readOrderedDate('2024/14/3', 'YDM')).toBe(serial);
  });

  it('reads run-together digits, month names and two-digit years', () => {
    expect(readOrderedDate('20240314', 'YMD')).toBe(dateToSerial(2024, 3, 14));
    expect(readOrderedDate('140324', 'DMY')).toBe(dateToSerial(2024, 3, 14));
    expect(readOrderedDate('14 Mar 2024', 'DMY')).toBe(dateToSerial(2024, 3, 14));
    expect(readOrderedDate('March 14, 95', 'MDY')).toBe(dateToSerial(1995, 3, 14));
  });

  it('turns down dates that don’t exist', () => {
    expect(readOrderedDate('4/31/2024', 'MDY')).toBeUndefined();
    expect(readOrderedDate('13/1/2024', 'MDY')).toBeUndefined();
    expect(readOrderedDate('3/14', 'MDY')).toBeUndefined();
  });
});
