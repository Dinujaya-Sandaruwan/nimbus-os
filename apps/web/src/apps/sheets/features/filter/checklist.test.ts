import { describe, expect, it } from 'vitest';

import { createAutoFilter } from '../../shared/model/filter';

import {
  columnChecklist,
  criteriaFrom,
  dayKey,
  isAllSelected,
  searchChecklist,
  selectAll,
  selectionFor,
} from './checklist';
import { serial, testBook } from './filterTestUtils';

function book() {
  const test = testBook([
    ['Item', 'When'],
    ['pear', serial(2025, 3, 4)],
    [10, serial(2025, 3, 5)],
    ['Apple', serial(2026, 1, 9)],
    ['apple', null],
    [2, serial(2025, 4, 1)],
    [null, null],
  ]);
  for (let row = 1; row <= 5; row++) test.style(row, 1, { numFmt: 'm/d/yyyy' });
  const filter = createAutoFilter({ top: 0, left: 0, bottom: 6, right: 1 });
  return { ...test, filter };
}

describe('columnChecklist', () => {
  it('lists each value once, numbers first, then text, with (Blanks)', () => {
    const { sheet, filter, ctx } = book();
    const list = columnChecklist(sheet, filter, 0, ctx);
    expect(list.values.map((item) => item.text)).toEqual(['2', '10', 'Apple', 'pear']);
    expect(list.blanks).toBe(true);
    expect(list.kind).toBe('text');
  });

  it('gathers dates into years, months and days', () => {
    const { sheet, filter, ctx } = book();
    const list = columnChecklist(sheet, filter, 1, ctx);
    expect(list.kind).toBe('date');
    expect(list.dates).toEqual([
      {
        year: 2025,
        months: [
          { month: 3, days: [4, 5] },
          { month: 4, days: [1] },
        ],
      },
      { year: 2026, months: [{ month: 1, days: [9] }] },
    ]);
  });

  it('lists only the rows other columns leave', () => {
    const { sheet, filter, ctx } = book();
    filter.columns = [
      {
        col: 1,
        criteria: {
          kind: 'values',
          values: [],
          blank: false,
          dates: [{ grouping: 'year', year: 2025 }],
        },
      },
    ];
    expect(columnChecklist(sheet, filter, 0, ctx).values.map((item) => item.text)).toEqual([
      '2',
      '10',
      'pear',
    ]);
  });
});

describe('selections', () => {
  it('turns ticks into a filter, gathering whole months and years', () => {
    const { sheet, filter, ctx } = book();
    const list = columnChecklist(sheet, filter, 1, ctx);
    const all = selectAll(list);
    expect(isAllSelected(list, all)).toBe(true);
    expect(criteriaFrom(list, all)).toBeUndefined();
    all.days.delete(dayKey(2025, 3, 5));
    all.blank = false;
    expect(criteriaFrom(list, all)).toEqual({
      kind: 'values',
      values: [],
      blank: false,
      dates: [
        { grouping: 'day', year: 2025, month: 3, day: 4 },
        { grouping: 'month', year: 2025, month: 4 },
        { grouping: 'year', year: 2026 },
      ],
    });
  });

  it('ticks what a checklist filter lets through', () => {
    const { sheet, filter, ctx } = book();
    const list = columnChecklist(sheet, filter, 0, ctx);
    const selection = selectionFor(list, {
      kind: 'values',
      values: ['APPLE', '10'],
      blank: false,
      dates: [],
    });
    expect([...selection.values]).toEqual(['10', 'apple']);
    expect(selection.blank).toBe(false);
    expect(selectionFor(list, { kind: 'top10', top: true, percent: false, value: 3 })).toEqual(
      selectAll(list),
    );
  });

  it('searches values, years, month names and days with wildcards', () => {
    const { sheet, filter, ctx } = book();
    const items = columnChecklist(sheet, filter, 0, ctx);
    expect(searchChecklist(items, 'p').values.map((item) => item.text)).toEqual(['Apple', 'pear']);
    expect(searchChecklist(items, '?ear').values.map((item) => item.text)).toEqual(['pear']);
    const dates = columnChecklist(sheet, filter, 1, ctx);
    expect(searchChecklist(dates, 'april').dates).toEqual([
      { year: 2025, months: [{ month: 4, days: [1] }] },
    ]);
    expect(searchChecklist(dates, '2026').dates).toHaveLength(1);
  });
});
