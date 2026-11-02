import { describe, expect, it } from 'vitest';

import {
  dateToSerial,
  dayOfYear,
  daysInMonth,
  partsToSerial,
  serialToDate,
  serialToParts,
  timeToSerial,
  weekday,
} from './dates';

describe('date serials', () => {
  it.each([
    [0, 1900, 1, 0],
    [1, 1900, 1, 1],
    [31, 1900, 1, 31],
    [59, 1900, 2, 28],
    [60, 1900, 2, 29],
    [61, 1900, 3, 1],
    [366, 1900, 12, 31],
    [367, 1901, 1, 1],
    [36526, 2000, 1, 1],
    [44927, 2023, 1, 1],
    [46085, 2026, 3, 4],
    [2958465, 9999, 12, 31],
  ])('reads serial %d as %d-%d-%d', (serial, year, month, day) => {
    expect(serialToDate(serial)).toEqual({ year, month, day });
    expect(serialToDate(serial + 0.75)).toEqual({ year, month, day });
    if (day > 0) expect(dateToSerial(year, month, day)).toBe(serial);
  });

  it('has no dates before serial 0 or after 9999', () => {
    expect(serialToDate(-1)).toBeUndefined();
    expect(serialToDate(-0.5)).toBeUndefined();
    expect(serialToDate(2958466)).toBeUndefined();
    expect(serialToDate(Number.NaN)).toBeUndefined();
  });

  it('counts the 1904 system from 1 January 1904', () => {
    expect(serialToDate(0, 1904)).toEqual({ year: 1904, month: 1, day: 1 });
    expect(serialToDate(59, 1904)).toEqual({ year: 1904, month: 2, day: 29 });
    expect(serialToDate(43465, 1904)).toEqual({ year: 2023, month: 1, day: 1 });
    expect(dateToSerial(2023, 1, 1, 1904)).toBe(43465);
    expect(dateToSerial(1903, 12, 31, 1904)).toBeUndefined();
  });

  it('normalises dates as DATE() does', () => {
    expect(dateToSerial(2023, 13, 1)).toBe(dateToSerial(2024, 1, 1));
    expect(dateToSerial(2023, 0, 1)).toBe(dateToSerial(2022, 12, 1));
    expect(dateToSerial(2023, -1, 15)).toBe(dateToSerial(2022, 11, 15));
    expect(dateToSerial(2023, 3, 0)).toBe(dateToSerial(2023, 2, 28));
    expect(dateToSerial(2024, 3, 0)).toBe(dateToSerial(2024, 2, 29));
    expect(dateToSerial(2023, 1, 32)).toBe(dateToSerial(2023, 2, 1));
    expect(dateToSerial(2023, 1, -1)).toBe(dateToSerial(2022, 12, 30));
    expect(dateToSerial(108, 1, 2)).toBe(dateToSerial(2008, 1, 2));
    expect(dateToSerial(0, 1, 1)).toBe(1);
    expect(dateToSerial(2023.9, 1.9, 1.9)).toBe(44927);
  });

  it('keeps the fictitious 29 February 1900', () => {
    expect(dateToSerial(1900, 2, 29)).toBe(60);
    expect(dateToSerial(1900, 3, 0)).toBe(60);
    expect(dateToSerial(1900, 1, 60)).toBe(60);
    expect(dateToSerial(1900, 1, 0)).toBe(0);
    expect(daysInMonth(1900, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 4)).toBe(30);
  });

  it('gives #NUM! dates as undefined', () => {
    expect(dateToSerial(-1, 1, 1)).toBeUndefined();
    expect(dateToSerial(10000, 1, 1)).toBeUndefined();
    expect(dateToSerial(1900, 1, -1)).toBeUndefined();
    expect(dateToSerial(9999, 12, 32)).toBeUndefined();
  });

  it('reads the time of day to the millisecond', () => {
    expect(serialToParts(44927.5)).toEqual({
      year: 2023,
      month: 1,
      day: 1,
      hour: 12,
      minute: 0,
      second: 0,
      millisecond: 0,
    });
    expect(serialToParts(0.5 + 1 / 86400 + 0.25 / 86400)).toMatchObject({
      hour: 12,
      second: 1,
      millisecond: 250,
    });
    // 23:59:59.9996 rounds up into the next day.
    expect(serialToParts(1 + 86399.9996 / 86400)).toMatchObject({
      day: 2,
      hour: 0,
      millisecond: 0,
    });
    expect(serialToParts(-0.1)).toBeUndefined();
  });

  it('writes dates and times back as serials', () => {
    const parts = { year: 2026, month: 3, day: 4, hour: 13, minute: 30, second: 0, millisecond: 0 };
    expect(partsToSerial(parts)).toBeCloseTo(46085 + 13.5 / 24, 10);
    expect(partsToSerial({ ...parts, year: -5 })).toBeUndefined();
  });

  it('wraps times as TIME() does', () => {
    expect(timeToSerial(12, 0, 0)).toBe(0.5);
    expect(timeToSerial(0, 90, 0)).toBe(1.5 / 24);
    expect(timeToSerial(25, 0, 0)).toBe(1 / 24);
    expect(timeToSerial(1, -30, 0)).toBe(0.5 / 24);
    expect(timeToSerial(0, 0, -1)).toBeUndefined();
  });

  it('names weekdays as WEEKDAY() does', () => {
    expect(weekday(0)).toBe(6);
    expect(weekday(1)).toBe(0);
    expect(weekday(60)).toBe(3);
    expect(weekday(61)).toBe(4);
    expect(weekday(46085)).toBe(3);
    expect(weekday(46085.9)).toBe(3);
    expect(weekday(0, 1904)).toBe(5);
  });

  it('counts the day of the year', () => {
    expect(dayOfYear(1)).toBe(1);
    expect(dayOfYear(60)).toBe(60);
    expect(dayOfYear(366)).toBe(366);
    expect(dayOfYear(46085)).toBe(63);
    expect(dayOfYear(-1)).toBeUndefined();
  });
});
