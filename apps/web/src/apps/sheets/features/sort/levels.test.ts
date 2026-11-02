import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createSheet } from '../../shared/model/sheet';
import { createSortState, valueCondition } from '../../shared/model/sort';
import { createStyleTable, patchStyle } from '../../shared/model/styles';

import {
  NO_KEY_MESSAGE,
  blankLevel,
  checkLevels,
  duplicateMessage,
  levelsFromState,
  orderLabels,
  sortKeys,
  stateFromLevels,
} from './levels';

const range = { top: 0, left: 0, bottom: 2, right: 2 };

function book() {
  const styles = createStyleTable();
  const sheet = createSheet(1, 'S');
  const date = patchStyle(styles, 0, { numFmt: 'm/d/yyyy' });
  [
    ['Name', 'Score', null],
    ['Ann', 3, 45000],
    ['Bob', 'n/a', 45001],
  ].forEach((values, row) =>
    values.forEach((value, col) => {
      if (value !== null)
        putCell(sheet, row, col, { value, ...(col === 2 ? { style: date } : {}) });
    }),
  );
  return { sheet, styles };
}

describe('sortKeys', () => {
  it('names columns by their header and tells text, numbers and dates apart', () => {
    const { sheet, styles } = book();
    expect(sortKeys(sheet, range, true, false, { styles })).toEqual([
      { line: 0, name: 'Name', kind: 'text' },
      { line: 1, name: 'Score', kind: 'text' },
      { line: 2, name: 'Column C', kind: 'date' },
    ]);
  });

  it('names columns by letter without a header, and rows by number left to right', () => {
    const { sheet, styles } = book();
    expect(sortKeys(sheet, range, false, false, { styles }).map((key) => key.name)).toEqual([
      'Column A',
      'Column B',
      'Column C',
    ]);
    const rows = sortKeys(sheet, range, true, true, { styles });
    expect(rows.map((key) => key.name)).toEqual(['Name', 'Ann', 'Bob']);
    expect(rows.map((key) => key.kind)).toEqual(['text', 'number', 'text']);
    expect(sortKeys(sheet, range, false, true, { styles })[0]?.name).toBe('Row 1');
  });

  it('labels orders by kind', () => {
    expect(orderLabels('text')).toEqual(['A to Z', 'Z to A']);
    expect(orderLabels('number')).toEqual(['Smallest to Largest', 'Largest to Smallest']);
    expect(orderLabels('date')).toEqual(['Oldest to Newest', 'Newest to Oldest']);
  });
});

describe('levels', () => {
  const keys = [
    { line: 0, name: 'Name', kind: 'text' as const },
    { line: 1, name: 'Score', kind: 'number' as const },
  ];

  it('refuses a level with no column and a column sorted by value twice', () => {
    expect(checkLevels([blankLevel()], keys)).toBe(NO_KEY_MESSAGE);
    const byScore = { ...blankLevel(), line: 1 };
    expect(checkLevels([byScore, { ...byScore, descending: true }], keys)).toBe(
      duplicateMessage('Score'),
    );
    expect(
      checkLevels([byScore, { ...byScore, sortOn: 'cellColor', color: '#FF0000' }], keys),
    ).toBeUndefined();
  });

  it('turns levels into a sort of the data below the header and back', () => {
    const state = stateFromLevels(
      [
        { ...blankLevel(), line: 1, descending: true },
        { line: 0, sortOn: 'cellColor', descending: false, color: null },
        { ...blankLevel(), line: 0, customList: ['b', 'a'] },
      ],
      range,
      { header: true, byColumns: false, caseSensitive: true },
    );
    expect(state.range).toEqual({ top: 1, left: 0, bottom: 2, right: 2 });
    expect(state.caseSensitive).toBe(true);
    expect(state.conditions).toEqual([
      { ref: { top: 1, left: 1, bottom: 2, right: 1 }, descending: true, sortBy: 'value' },
      {
        ref: { top: 1, left: 0, bottom: 2, right: 0 },
        descending: false,
        sortBy: 'cellColor',
        color: null,
      },
      {
        ref: { top: 1, left: 0, bottom: 2, right: 0 },
        descending: false,
        sortBy: 'value',
        customList: ['b', 'a'],
      },
    ]);
    expect(levelsFromState(state, state.range)).toEqual([
      { line: 1, sortOn: 'value', descending: true },
      { line: 0, sortOn: 'cellColor', descending: false, color: null },
      { line: 0, sortOn: 'value', descending: false, customList: ['b', 'a'] },
    ]);
  });

  it('opens blank on a sort of other data', () => {
    const other = createSortState({ top: 5, left: 0, bottom: 9, right: 0 }, [
      valueCondition({ top: 5, left: 0, bottom: 9, right: 0 }),
    ]);
    expect(levelsFromState(other, range)).toEqual([blankLevel()]);
    expect(levelsFromState(undefined, range)).toEqual([blankLevel()]);
  });

  it('keys rows when sorting left to right', () => {
    const state = stateFromLevels([{ ...blankLevel(), line: 0 }], range, {
      header: true,
      byColumns: true,
      caseSensitive: false,
    });
    expect(state.byColumns).toBe(true);
    expect(state.conditions[0]?.ref).toEqual({ top: 0, left: 1, bottom: 0, right: 2 });
  });
});
