import { describe, expect, it } from 'vitest';

import { createAutoFilter } from '../../shared/model/filter';
import { createSortState, valueCondition } from '../../shared/model/sort';

import { describeCriteria, dynamicLabel, filterButtonState } from './buttonState';

describe('filter buttons', () => {
  const range = { top: 2, left: 1, bottom: 9, right: 3 };

  it('shows all when the column is not filtered', () => {
    expect(filterButtonState(createAutoFilter(range), 0, 'Name')).toEqual({
      filtered: false,
      tooltip: 'Name: (Showing All)',
    });
  });

  it('describes the filter and marks the sorted column', () => {
    const filter = createAutoFilter(range);
    filter.columns = [
      { col: 1, criteria: { kind: 'values', values: ['East'], blank: false, dates: [] } },
    ];
    filter.sort = createSortState({ ...range, top: 3 }, [
      valueCondition({ top: 3, left: 2, bottom: 9, right: 2 }, true),
    ]);
    expect(filterButtonState(filter, 1, 'Region')).toEqual({
      filtered: true,
      sort: 'descending',
      tooltip: 'Region: Equals "East"\nSorted Descending',
    });
    expect(filterButtonState(filter, 0, 'Name').sort).toBeUndefined();
  });

  it('words each kind of filter', () => {
    expect(
      describeCriteria({
        kind: 'custom',
        and: false,
        conditions: [
          { operator: 'equal', value: 'a*' },
          { operator: 'greaterThan', value: '5' },
        ],
      }),
    ).toBe('Begins with "a" or Is greater than "5"');
    expect(describeCriteria({ kind: 'values', values: ['a', 'b'], blank: true, dates: [] })).toBe(
      'Multiple values',
    );
    expect(describeCriteria({ kind: 'values', values: [], blank: true, dates: [] })).toBe(
      'Equals (Blanks)',
    );
    expect(describeCriteria({ kind: 'top10', top: false, percent: true, value: 5 })).toBe(
      'Bottom 5 Percent',
    );
    expect(describeCriteria({ kind: 'dynamic', type: 'yearToDate' })).toBe('Year to Date');
    expect(describeCriteria({ kind: 'color', cellColor: false, color: null })).toBe('Font Color');
  });

  it('names the dynamic periods', () => {
    expect(dynamicLabel('Q3')).toBe('Quarter 3');
    expect(dynamicLabel('M2')).toBe('February');
    expect(dynamicLabel('aboveAverage')).toBe('Above Average');
  });
});
