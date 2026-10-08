import { describe, expect, it } from 'vitest';

import { dateToSerial } from '../../shared/format/dates';

import { addMonths, extendLine, linearAt, type Source } from './series';

const values = (sources: Source[], count: number, backward = false) =>
  extendLine(sources, count, backward).map((item) => item.value);
const plain = (...list: (number | string)[]): Source[] => list.map((value) => ({ value }));

describe('AutoFill series', () => {
  it('copies one number and continues the trend of several', () => {
    expect(values(plain(5), 2)).toEqual([5, 5]);
    expect(values(plain(1, 3), 3)).toEqual([5, 7, 9]);
    expect(values(plain(0.1, 0.2), 2)).toEqual([0.3, 0.4]);
    expect(values(plain(1, 2, 4), 1)[0]).toBeCloseTo(16 / 3);
    expect(values(plain(1, 2), 2, true)).toEqual([0, -1]);
  });

  it('steps a number in text and keeps leading zeros and ordinals', () => {
    expect(values(plain('Item 1'), 2)).toEqual(['Item 2', 'Item 3']);
    expect(values(plain('A001', 'A003'), 1)).toEqual(['A005']);
    expect(values(plain('1st'), 3)).toEqual(['2nd', '3rd', '4th']);
    expect(values(plain('Q3'), 3)).toEqual(['Q4', 'Q1', 'Q2']);
    expect(values(plain('Qtr 4'), 1)).toEqual(['Qtr 1']);
  });

  it('goes round day and month names in the case typed', () => {
    expect(values(plain('Mon'), 2)).toEqual(['Tue', 'Wed']);
    expect(values(plain('SATURDAY'), 2)).toEqual(['SUNDAY', 'MONDAY']);
    expect(values(plain('jan', 'mar'), 2)).toEqual(['may', 'jul']);
    expect(values(plain('January'), 1, true)).toEqual(['December']);
  });

  it('steps dates by days, months or years', () => {
    const day = (y: number, m: number, d: number): Source => ({
      value: dateToSerial(y, m, d) ?? 0,
      date: true,
    });
    const start = dateToSerial(2024, 1, 31) ?? 0;
    expect(values([day(2024, 1, 31)], 2)).toEqual([start + 1, start + 2]);
    expect(values([day(2024, 1, 15), day(2024, 2, 15)], 2)).toEqual([
      dateToSerial(2024, 3, 15),
      dateToSerial(2024, 4, 15),
    ]);
    expect(values([day(2020, 6, 1), day(2021, 6, 1)], 1)).toEqual([dateToSerial(2022, 6, 1)]);
    expect(addMonths(start, 1)).toBe(dateToSerial(2024, 2, 29));
  });

  it('repeats a mixed pattern, each kind carrying on its own series', () => {
    const items = extendLine(plain(1, 'x', 2), 6);
    expect(items.map((item) => item.value)).toEqual([2, undefined, 3, 3, undefined, 4]);
    expect(items.map((item) => item.from)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(extendLine([{ value: 3, formula: '=A1' }], 2)).toEqual([{ from: 0 }, { from: 0 }]);
    expect(extendLine(plain(1, 2), 2, false, 'copy')).toEqual([{ from: 0 }, { from: 1 }]);
  });

  it('fits a least-squares line', () => {
    expect(linearAt([2, 4, 6], 5)).toBe(12);
  });
});
