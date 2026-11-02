import { describe, expect, it } from 'vitest';

import { createPivotField, type PivotFilter } from '../../shared/model/pivot';
import {
  clearFieldFilters,
  fieldFiltered,
  passesLabelFilter,
  passingValues,
  setFieldFilter,
} from './filters';
import type { PivotItem } from './items';
import { salesTable } from './testData';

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

describe('setFieldFilter and clearFieldFilters', () => {
  const label: PivotFilter = { field: 0, type: 'captionBeginsWith', value1: 'E' };
  const value: PivotFilter = { field: 0, type: 'valueGreaterThan', value1: 5, dataField: 0 };

  it('keeps one filter per field, or one of each kind when allowed', () => {
    const table = salesTable({ filters: [label, { ...label, field: 1 }] });
    expect(setFieldFilter(table, value).filters).toEqual([{ ...label, field: 1 }, value]);
    const multiple = { ...table, options: { ...table.options, multipleFilters: true } };
    expect(setFieldFilter(multiple, value).filters).toEqual([label, { ...label, field: 1 }, value]);
  });

  it('clears a field’s filters and unticked items', () => {
    const table = salesTable({ filters: [label, value] });
    table.fields[0] = { ...createPivotField(), hidden: ['West'] };
    expect(fieldFiltered(table, 0)).toBe(true);
    const cleared = clearFieldFilters(table, 0);
    expect(cleared.filters).toEqual([]);
    expect(cleared.fields[0]?.hidden).toEqual([]);
    expect(fieldFiltered(cleared, 0)).toBe(false);
  });
});
