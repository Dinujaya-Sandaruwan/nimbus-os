import { describe, expect, it } from 'vitest';

import type { DynamicFilterType } from '../../shared/model/filter';

import { dynamicSpan, periodMonths } from './dynamicDates';
import { serial, TODAY } from './filterTestUtils';

const span = (type: DynamicFilterType, today = TODAY) => dynamicSpan(type, today);
const days = (from: number[], to: number[]) => ({
  from: serial(from[0] ?? 0, from[1] ?? 0, from[2] ?? 0),
  to: serial(to[0] ?? 0, to[1] ?? 0, to[2] ?? 0),
});

describe('dynamicSpan', () => {
  it('covers single days around today', () => {
    expect(span('today')).toEqual(days([2026, 10, 2], [2026, 10, 3]));
    expect(span('yesterday')).toEqual(days([2026, 10, 1], [2026, 10, 2]));
    expect(span('tomorrow')).toEqual(days([2026, 10, 3], [2026, 10, 4]));
  });

  it('runs weeks Sunday to Saturday', () => {
    // Friday 2 October 2026 is in the week of Sunday 27 September.
    expect(span('thisWeek')).toEqual(days([2026, 9, 27], [2026, 10, 4]));
    expect(span('lastWeek')).toEqual(days([2026, 9, 20], [2026, 9, 27]));
    expect(span('nextWeek')).toEqual(days([2026, 10, 4], [2026, 10, 11]));
    // A Sunday starts its own week.
    expect(dynamicSpan('thisWeek', serial(2026, 9, 27))).toEqual(
      days([2026, 9, 27], [2026, 10, 4]),
    );
  });

  it('covers months, quarters and years, across year ends', () => {
    expect(span('thisMonth')).toEqual(days([2026, 10, 1], [2026, 11, 1]));
    expect(span('lastMonth')).toEqual(days([2026, 9, 1], [2026, 10, 1]));
    expect(span('nextMonth')).toEqual(days([2026, 11, 1], [2026, 12, 1]));
    expect(dynamicSpan('nextMonth', serial(2026, 12, 15))).toEqual(
      days([2027, 1, 1], [2027, 2, 1]),
    );
    expect(dynamicSpan('lastMonth', serial(2026, 1, 15))).toEqual(
      days([2025, 12, 1], [2026, 1, 1]),
    );
    expect(span('thisQuarter')).toEqual(days([2026, 10, 1], [2027, 1, 1]));
    expect(span('lastQuarter')).toEqual(days([2026, 7, 1], [2026, 10, 1]));
    expect(span('nextQuarter')).toEqual(days([2027, 1, 1], [2027, 4, 1]));
    expect(dynamicSpan('lastQuarter', serial(2026, 2, 1))).toEqual(
      days([2025, 10, 1], [2026, 1, 1]),
    );
    expect(span('thisYear')).toEqual(days([2026, 1, 1], [2027, 1, 1]));
    expect(span('lastYear')).toEqual(days([2025, 1, 1], [2026, 1, 1]));
    expect(span('nextYear')).toEqual(days([2027, 1, 1], [2028, 1, 1]));
    expect(span('yearToDate')).toEqual(days([2026, 1, 1], [2026, 10, 3]));
  });

  it('has no span for averages and the periods of any year', () => {
    expect(span('aboveAverage')).toBeUndefined();
    expect(span('Q1')).toBeUndefined();
    expect(span('M12')).toBeUndefined();
  });

  it('counts in the 1904 date system too', () => {
    const today1904 = TODAY - 1462;
    expect(dynamicSpan('thisMonth', today1904, 1904)).toEqual({
      from: serial(2026, 10, 1) - 1462,
      to: serial(2026, 11, 1) - 1462,
    });
    expect(dynamicSpan('thisWeek', today1904, 1904)?.from).toBe(serial(2026, 9, 27) - 1462);
  });
});

describe('periodMonths', () => {
  it('gives the months of a quarter or a month of any year', () => {
    expect(periodMonths('Q1')).toEqual([1, 2, 3]);
    expect(periodMonths('Q4')).toEqual([10, 11, 12]);
    expect(periodMonths('M7')).toEqual([7]);
    expect(periodMonths('M12')).toEqual([12]);
    expect(periodMonths('today')).toBeUndefined();
  });
});
