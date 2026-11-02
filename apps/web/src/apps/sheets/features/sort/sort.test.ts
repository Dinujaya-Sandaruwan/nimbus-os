import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import type { CellInput } from '../../shared/engine/engine';
import { getCell, putCell } from '../../shared/model/cells';
import { createSheet, type Sheet } from '../../shared/model/sheet';
import { createSortState, valueCondition, type SortCondition } from '../../shared/model/sort';
import { createStyleTable, patchStyle } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';

import { BUILTIN_LISTS } from './customLists';
import { ARRAY_MESSAGE, MERGED_MESSAGE, applySortResult, sortRange, type SortResult } from './sort';

function sheetOf(rows: CellValue[][]): Sheet {
  const sheet = createSheet(1, 'Sheet1');
  rows.forEach((values, r) =>
    values.forEach((value, c) => {
      if (value !== null) putCell(sheet, r, c, { value });
    }),
  );
  return sheet;
}

const column = (sheet: Sheet, col: number, top: number, bottom: number) => {
  const values: CellValue[] = [];
  for (let row = top; row <= bottom; row++) values.push(getCell(sheet, row, col)?.value ?? null);
  return values;
};

// A stand-in for the engine: constants go in as values, formulas as text.
function apply(sheet: Sheet, result: SortResult | { error: string }): void {
  if ('error' in result) throw new Error(result.error);
  applySortResult(sheet, result, (row, col, input: CellInput) => {
    const old = getCell(sheet, row, col);
    const cell =
      input !== null && typeof input === 'object' && 'formula' in input
        ? { formula: input.formula, value: null }
        : { value: input };
    putCell(sheet, row, col, { ...(old?.style ? { style: old.style } : {}), ...cell });
  });
}

const options = () => ({ styles: createStyleTable(), theme: OFFICE_THEME });
const by = (col: number, descending = false, bottom = 9): SortCondition =>
  valueCondition({ top: 1, left: col, bottom, right: col }, descending);

describe('sortRange', () => {
  it('sorts rows by one column, moving whole rows, blanks last', () => {
    const sheet = sheetOf([
      ['Name', 'Score'],
      ['Cy', 2],
      ['Ann', null],
      ['Bob', 1],
    ]);
    const range = { top: 1, left: 0, bottom: 3, right: 1 };
    apply(sheet, sortRange(sheet, createSortState(range, [by(1, false, 3)]), options()));
    expect(column(sheet, 0, 0, 3)).toEqual(['Name', 'Bob', 'Cy', 'Ann']);
    expect(column(sheet, 1, 1, 3)).toEqual([1, 2, null]);
    expect(sheet.sortState?.conditions).toHaveLength(1);
  });

  it('breaks ties with later levels and keeps the rest in order', () => {
    const sheet = sheetOf([
      ['T', 'N', 'id'],
      ['b', 2, 1],
      ['a', 2, 2],
      ['b', 1, 3],
      ['a', 2, 4],
    ]);
    const range = { top: 1, left: 0, bottom: 4, right: 2 };
    const state = createSortState(range, [by(0, false, 4), by(1, true, 4)]);
    apply(sheet, sortRange(sheet, state, options()));
    expect(column(sheet, 2, 1, 4)).toEqual([2, 4, 1, 3]);
  });

  it('honours case sensitivity, small letters first', () => {
    const sheet = sheetOf([['B'], ['a'], ['A'], ['b']]);
    const range = { top: 0, left: 0, bottom: 3, right: 0 };
    const state = { ...createSortState(range, [by(0)]), caseSensitive: true };
    state.conditions = [valueCondition({ top: 0, left: 0, bottom: 3, right: 0 })];
    apply(sheet, sortRange(sheet, state, options()));
    expect(column(sheet, 0, 0, 3)).toEqual(['a', 'A', 'b', 'B']);
  });

  it('sorts by a custom list', () => {
    const sheet = sheetOf([['Mar'], ['Jan'], ['Dec'], ['Feb']]);
    const range = { top: 0, left: 0, bottom: 3, right: 0 };
    const condition = { ...valueCondition(range), customList: [...(BUILTIN_LISTS[2] ?? [])] };
    apply(sheet, sortRange(sheet, createSortState(range, [condition]), options()));
    expect(column(sheet, 0, 0, 3)).toEqual(['Jan', 'Feb', 'Mar', 'Dec']);
  });

  it('puts a cell colour on top or on the bottom', () => {
    const opts = options();
    const red = patchStyle(opts.styles, 0, { fill: { pattern: 'solid', color: '#FF0000' } });
    const sheet = sheetOf([[1], [2], [3], [4]]);
    putCell(sheet, 1, 0, { value: 2, style: red });
    putCell(sheet, 3, 0, { value: 4, style: red });
    const range = { top: 0, left: 0, bottom: 3, right: 0 };
    const onTop: SortCondition = {
      ...valueCondition(range),
      sortBy: 'cellColor',
      color: '#ff0000',
    };
    apply(sheet, sortRange(sheet, createSortState(range, [onTop]), opts));
    expect(column(sheet, 0, 0, 3)).toEqual([2, 4, 1, 3]);
    expect(getCell(sheet, 0, 0)?.style).toBe(red);
    expect(getCell(sheet, 2, 0)?.style).toBeUndefined();
    const onBottom = { ...onTop, descending: true };
    apply(sheet, sortRange(sheet, createSortState(range, [onBottom]), opts));
    expect(column(sheet, 0, 0, 3)).toEqual([1, 3, 2, 4]);
  });

  it('sorts by font colour and by icon', () => {
    const opts = options();
    const blue = patchStyle(opts.styles, 0, { fontColor: { theme: 4 } });
    const sheet = sheetOf([[1], [2], [3]]);
    putCell(sheet, 2, 0, { value: 3, style: blue });
    const range = { top: 0, left: 0, bottom: 2, right: 0 };
    const font: SortCondition = {
      ...valueCondition(range),
      sortBy: 'fontColor',
      color: OFFICE_THEME.colors.accent1,
    };
    apply(sheet, sortRange(sheet, createSortState(range, [font]), opts));
    expect(column(sheet, 0, 0, 2)).toEqual([3, 1, 2]);
    const icon: SortCondition = {
      ...valueCondition(range),
      sortBy: 'icon',
      iconSet: '3Arrows',
      iconId: 2,
    };
    const iconAt = (row: number) => (row === 2 ? { iconSet: '3Arrows', iconId: 2 } : undefined);
    apply(sheet, sortRange(sheet, createSortState(range, [icon]), { ...opts, iconAt }));
    expect(column(sheet, 0, 0, 2)).toEqual([2, 3, 1]);
  });

  it('moves formulas with their rows, shifting relative references', () => {
    const sheet = sheetOf([
      [3, null],
      [1, null],
    ]);
    putCell(sheet, 0, 1, { formula: 'A1*2+$A$1', value: 9 });
    const range = { top: 0, left: 0, bottom: 1, right: 1 };
    const result = sortRange(sheet, createSortState(range, [by(0, false, 1)]), options());
    apply(sheet, result);
    expect(getCell(sheet, 1, 1)?.formula).toBe('A2*2+$A$1');
    expect(getCell(sheet, 0, 1)).toBeUndefined();
  });

  it('leaves hidden rows where they are', () => {
    const sheet = sheetOf([[3], [9], [1], [2]]);
    sheet.hiddenRows.add(1);
    const range = { top: 0, left: 0, bottom: 3, right: 0 };
    apply(sheet, sortRange(sheet, createSortState(range, [by(0, false, 3)]), options()));
    expect(column(sheet, 0, 0, 3)).toEqual([1, 9, 2, 3]);
  });

  it('sorts left to right by a row', () => {
    const sheet = sheetOf([
      ['Q', 3, 1, 2],
      ['x', 'c', 'a', 'b'],
    ]);
    const range = { top: 0, left: 1, bottom: 1, right: 3 };
    const state = {
      ...createSortState(range, [valueCondition({ top: 0, left: 1, bottom: 0, right: 3 })]),
      byColumns: true,
    };
    apply(sheet, sortRange(sheet, state, options()));
    expect([1, 2, 3].map((col) => getCell(sheet, 1, col)?.value)).toEqual(['a', 'b', 'c']);
  });

  it('moves single-row merges with their rows and refuses taller ones', () => {
    const sheet = sheetOf([[2], [1]]);
    sheet.merges = [{ top: 0, left: 1, bottom: 0, right: 2 }];
    const range = { top: 0, left: 0, bottom: 1, right: 2 };
    const result = sortRange(sheet, createSortState(range, [by(0, false, 1)]), options());
    expect('merges' in result && result.merges).toEqual([{ top: 1, left: 1, bottom: 1, right: 2 }]);
    sheet.merges = [{ top: 0, left: 1, bottom: 1, right: 1 }];
    expect(sortRange(sheet, createSortState(range, [by(0)]), options())).toEqual({
      error: MERGED_MESSAGE,
    });
  });

  it('refuses to move part of a spilled array', () => {
    const sheet = sheetOf([[2], [1]]);
    putCell(sheet, 0, 1, { formula: 'SEQUENCE(2)', value: 1, spill: { rows: 2, cols: 1 } });
    const range = { top: 0, left: 0, bottom: 1, right: 1 };
    expect(sortRange(sheet, createSortState(range, [by(0)]), options())).toEqual({
      error: ARRAY_MESSAGE,
    });
  });
});
