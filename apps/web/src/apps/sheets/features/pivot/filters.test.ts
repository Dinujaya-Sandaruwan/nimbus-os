import { describe, expect, it } from 'vitest';

import type { PivotFilter } from '../../shared/model/pivot';
import { passesLabelFilter, passingValues } from './filters';
import type { PivotItem } from './items';

const item = (label: string, value: PivotItem['value'] = label): PivotItem => ({
  value,
  label,
  sort: value,
  blank: false,
});

const filter = (
  type: PivotFilter['type'],
  value1: string | number,
  extra: Partial<PivotFilter> = {},
) => ({ field: 0, type, value1, ...extra });

describe('pivot filters', () => {
  it('matches labels ignoring case, with wildcards', () => {
    expect(passesLabelFilter(filter('captionEqual', 'e*t'), item('East'))).toBe(true);
    expect(passesLabelFilter(filter('captionContains', 'AS'), item('East'))).toBe(true);
    expect(passesLabelFilter(filter('captionNotEndsWith', 't'), item('East'))).toBe(false);
    expect(passesLabelFilter(filter('captionGreaterThan', 'M'), item('North'))).toBe(true);
    expect(passesLabelFilter(filter('captionBetween', 5, { value2: 10 }), item('7', 7))).toBe(true);
    expect(passesLabelFilter(filter('captionBetween', 5, { value2: 10 }), item('70', 70))).toBe(
      false,
    );
  });

  it('compares totals, skipping items without numbers', () => {
    expect(passingValues(filter('valueGreaterThan', 10), [5, 20, null])).toEqual([
      false,
      true,
      false,
    ]);
    expect(passingValues(filter('valueNotBetween', 10, { value2: 1 }), [5, 20])).toEqual([
      false,
      true,
    ]);
  });

  it('keeps the top or bottom N, ties at the cut included', () => {
    expect(passingValues(filter('count', 2, { top: true }), [5, 9, 7, 7])).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(passingValues(filter('count', 1, { top: false }), [5, 9, 7])).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('keeps the items making up a percent or a sum, largest first', () => {
    expect(passingValues(filter('percent', 50, { top: true }), [10, 60, 30])).toEqual([
      false,
      true,
      false,
    ]);
    expect(passingValues(filter('sum', 80, { top: true }), [10, 60, 30])).toEqual([
      false,
      true,
      true,
    ]);
  });
});
