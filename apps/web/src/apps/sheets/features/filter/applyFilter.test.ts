import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createAutoFilter, type AutoFilter, type FilterCriteria } from '../../shared/model/filter';

import {
  applyAutoFilter,
  clearFilters,
  growFilterRange,
  reapplyAutoFilter,
  rowsShownByOthers,
  setColumnFilter,
  showFilterResult,
  showFilteredRows,
  top10Cutoff,
} from './applyFilter';
import { serial, testBook } from './filterTestUtils';

const RANGE = { top: 0, left: 0, bottom: 6, right: 1 };

function people() {
  return testBook([
    ['Name', 'Score'],
    ['Ann', 90],
    ['Bob', 75],
    ['Cy', 90],
    ['Di', 60],
    ['Ed', null],
    ['Flo', 82],
  ]);
}

const filterOn = (col: number, criteria: FilterCriteria): AutoFilter =>
  setColumnFilter(createAutoFilter(RANGE), col, criteria);

const sorted = (rows: Set<number>) => [...rows].sort((a, b) => a - b);

describe('applyAutoFilter', () => {
  it('shows rows whose cell is ticked in the checklist', () => {
    const { sheet, ctx } = people();
    const filter = filterOn(0, { kind: 'values', values: ['ann', 'Di'], blank: false, dates: [] });
    const result = applyAutoFilter(sheet, filter, ctx);
    expect(sorted(result.shown)).toEqual([1, 4]);
    expect(sorted(result.hidden)).toEqual([2, 3, 5, 6]);
  });

  it('needs every filtered column to pass', () => {
    const { sheet, ctx } = people();
    let filter = filterOn(1, {
      kind: 'custom',
      and: true,
      conditions: [{ operator: 'greaterThan', value: '70' }],
    });
    filter = setColumnFilter(filter, 0, {
      kind: 'custom',
      and: false,
      conditions: [{ operator: 'equal', value: 'B*' }],
    });
    expect(sorted(applyAutoFilter(sheet, filter, ctx).shown)).toEqual([2]);
  });

  it('keeps ties at the Top 10 cut-off and records it', () => {
    const { sheet, ctx } = people();
    const filter = filterOn(1, { kind: 'top10', top: true, percent: false, value: 1 });
    const result = applyAutoFilter(sheet, filter, ctx);
    expect(sorted(result.shown)).toEqual([1, 3]);
    expect(result.filter.columns[0]?.criteria).toMatchObject({ filterValue: 90 });
  });

  it('works out Top 10 percent and bottom items', () => {
    expect(top10Cutoff([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], top(true, true, 30))).toBe(8);
    expect(top10Cutoff([5, 1, 3], top(false, false, 2))).toBe(3);
    expect(top10Cutoff([5, 1, 3], top(true, true, 1))).toBe(5);
    expect(top10Cutoff([], top(true, false, 10))).toBeUndefined();
  });

  it('filters above the average and records it', () => {
    const { sheet, ctx } = people();
    const result = applyAutoFilter(
      sheet,
      filterOn(1, { kind: 'dynamic', type: 'aboveAverage' }),
      ctx,
    );
    expect(sorted(result.shown)).toEqual([1, 3, 6]);
    expect(result.filter.columns[0]?.criteria).toMatchObject({ value: 79.4 });
  });

  it('filters dates relative to today and keeps the span', () => {
    const { sheet, ctx } = testBook([
      ['When'],
      [serial(2026, 10, 1)],
      [serial(2026, 9, 30)],
      [serial(2026, 10, 31)],
      ['soon'],
    ]);
    const filter = setColumnFilter(createAutoFilter({ top: 0, left: 0, bottom: 4, right: 0 }), 0, {
      kind: 'dynamic',
      type: 'thisMonth',
    });
    const result = applyAutoFilter(sheet, filter, ctx);
    expect(sorted(result.shown)).toEqual([1, 3]);
    expect(result.filter.columns[0]?.criteria).toMatchObject({
      value: serial(2026, 10, 1),
      maxValue: serial(2026, 11, 1),
    });
  });

  it('filters by cell colour, a theme colour matching its hex', () => {
    const { sheet, ctx, style } = people();
    style(1, 0, { fill: { pattern: 'solid', color: { theme: 4 } } });
    style(2, 0, { fill: { pattern: 'solid', color: ctx.theme.colors.accent1 } });
    const filter = filterOn(0, { kind: 'color', cellColor: true, color: { theme: 4 } });
    expect(sorted(applyAutoFilter(sheet, filter, ctx).shown)).toEqual([1, 2]);
    const none = filterOn(0, { kind: 'color', cellColor: true, color: null });
    expect(sorted(applyAutoFilter(sheet, none, ctx).shown)).toEqual([3, 4, 5, 6]);
  });

  it('filters by icon, or by no icon', () => {
    const { sheet, ctx } = people();
    ctx.iconAt = (row) => (row === 2 ? { iconSet: '3Arrows', iconId: 0 } : undefined);
    const arrow = filterOn(1, { kind: 'icon', iconSet: '3Arrows', iconId: 0 });
    expect(sorted(applyAutoFilter(sheet, arrow, ctx).shown)).toEqual([2]);
    const noIcon = filterOn(1, { kind: 'icon', iconSet: '3Arrows' });
    expect(sorted(applyAutoFilter(sheet, noIcon, ctx).shown)).toEqual([1, 3, 4, 5, 6]);
  });

  it('lists what the other columns let through for a drop-down', () => {
    const { sheet, ctx } = people();
    let filter = filterOn(1, { kind: 'top10', top: true, percent: false, value: 2 });
    filter = setColumnFilter(filter, 0, {
      kind: 'values',
      values: ['Ann'],
      blank: false,
      dates: [],
    });
    expect(rowsShownByOthers(sheet, filter, 0, ctx).sort()).toEqual([1, 3]);
  });
});

describe('putting a filter on the sheet', () => {
  it('hides failing rows as filtered and shows passing ones', () => {
    const { sheet } = people();
    sheet.hiddenRows.add(2);
    showFilterResult(sheet, { hidden: new Set([3, 4]), shown: new Set([2]) });
    expect(sorted(sheet.hiddenRows)).toEqual([3, 4]);
    expect(sorted(sheet.filteredRows ?? new Set())).toEqual([3, 4]);
  });

  it('shows filtered rows again but leaves rows hidden by hand', () => {
    const { sheet } = people();
    sheet.hiddenRows.add(5);
    showFilterResult(sheet, { hidden: new Set([1, 3]), shown: new Set() });
    showFilteredRows(sheet, { top: 0, left: 0, bottom: 2, right: 1 });
    expect(sorted(sheet.hiddenRows)).toEqual([3, 5]);
    showFilteredRows(sheet);
    expect(sorted(sheet.hiddenRows)).toEqual([5]);
    expect(sheet.filteredRows).toBeUndefined();
  });
});

describe('editing a filter', () => {
  it('sets and clears one column, keeping hidden buttons', () => {
    let filter = filterOn(1, { kind: 'dynamic', type: 'today' });
    filter = { ...filter, columns: [...filter.columns, { col: 0, hiddenButton: true }] };
    filter = setColumnFilter(filter, 1, undefined);
    expect(filter.columns).toEqual([{ col: 0, hiddenButton: true }]);
    filter = setColumnFilter(filter, 0, { kind: 'dynamic', type: 'today' });
    expect(clearFilters(filter).columns).toEqual([{ col: 0, hiddenButton: true }]);
  });

  it('grows over rows typed under the range when reapplied', () => {
    const { sheet, ctx } = people();
    putCell(sheet, 7, 1, { value: 99 });
    putCell(sheet, 9, 0, { value: 'far' });
    expect(growFilterRange(sheet, RANGE)).toEqual({ ...RANGE, bottom: 7 });
    const filter = filterOn(1, { kind: 'top10', top: true, percent: false, value: 1 });
    const result = reapplyAutoFilter(sheet, filter, ctx);
    expect(result.filter.range.bottom).toBe(7);
    expect(sorted(result.shown)).toEqual([7]);
  });
});

function top(isTop: boolean, percent: boolean, value: number) {
  return { kind: 'top10' as const, top: isTop, percent, value };
}
