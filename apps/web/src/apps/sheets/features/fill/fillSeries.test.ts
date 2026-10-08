import { describe, expect, it } from 'vitest';

import { dateToSerial } from '../../shared/format/dates';
import { getValue } from '../../shared/model/cells';
import { patchStyle } from '../../shared/model/styles';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import {
  addWeekdays,
  defaultSeriesOptions,
  fillSeries,
  growthAt,
  type SeriesOptions,
} from './fillSeries';

const range = (top: number, left: number, bottom = top, right = left) => ({
  top,
  left,
  bottom,
  right,
});

function withCells(cells: [number, number, number | string][]): SheetsStore {
  const store = createSheetsStore();
  const state = store.getState();
  state.transact('x', (tx) => {
    for (const [row, col, value] of cells) tx.setCell(state.activeSheet, row, col, value);
  });
  return store;
}

const linear: SeriesOptions = { axis: 'cols', type: 'linear', unit: 'day', step: 1, trend: false };

function run(
  store: SheetsStore,
  target: ReturnType<typeof range>,
  options: Partial<SeriesOptions>,
) {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  return state.transact('Series', (tx) => fillSeries(tx, sheet, target, { ...linear, ...options }));
}

const columnValues = (store: SheetsStore, col: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    getValue(activeSheetOf(store.getState()), from + i, col),
  );

describe('Fill Series', () => {
  it('steps linear and growth series down each column, stopping at the stop value', () => {
    const store = withCells([
      [0, 0, 2],
      [0, 1, 1],
    ]);
    run(store, range(0, 0, 4, 0), { step: 3, stop: 9 });
    expect(columnValues(store, 0, 0, 4)).toEqual([2, 5, 8, null, null]);
    run(store, range(0, 1, 3, 1), { type: 'growth', step: 2 });
    expect(columnValues(store, 1, 0, 3)).toEqual([1, 2, 4, 8]);
  });

  it('runs a single cell on to the stop value and gives the cells filled', () => {
    const store = withCells([[0, 0, 1]]);
    expect(run(store, range(0, 0), { axis: 'rows', stop: 4 })).toEqual(range(0, 0, 0, 3));
    expect(run(store, range(0, 0), { axis: 'rows' })).toEqual(range(0, 0));
  });

  it('steps dates by day, weekday, month or year', () => {
    const friday = dateToSerial(2024, 1, 5) ?? 0;
    const store = withCells([
      [0, 0, friday],
      [0, 1, friday],
    ]);
    run(store, range(0, 0, 2, 0), { type: 'date', unit: 'weekday' });
    expect(columnValues(store, 0, 1, 2)).toEqual([friday + 3, friday + 4]);
    run(store, range(0, 1, 2, 1), { type: 'date', unit: 'month', step: 2 });
    expect(columnValues(store, 1, 1, 2)).toEqual([
      dateToSerial(2024, 3, 5),
      dateToSerial(2024, 5, 5),
    ]);
    expect(addWeekdays(friday, -1)).toBe(friday - 1);
  });

  it('fits a trend to the values there, replacing them', () => {
    const store = withCells([
      [0, 0, 1],
      [1, 0, 2],
      [2, 0, 4],
    ]);
    run(store, range(0, 0, 3, 0), { trend: true });
    const values = columnValues(store, 0, 0, 3) as number[];
    expect(values[0]).toBeCloseTo(5 / 6);
    expect(values[3]).toBeCloseTo(16 / 3);
    expect(growthAt([1, 2, 4], 3)).toBeCloseTo(8);
  });

  it('autofills from the first filled cells', () => {
    const store = withCells([
      [0, 0, 'Jan'],
      [0, 1, 'Mar'],
    ]);
    run(store, range(0, 0, 0, 3), { axis: 'rows', type: 'auto' });
    const sheet = activeSheetOf(store.getState());
    expect([2, 3].map((col) => getValue(sheet, 0, col))).toEqual(['May', 'Jul']);
  });

  it('starts down the columns of a tall selection, by date on a date', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    expect(defaultSeriesOptions(sheet, state.engine.workbook.styles, range(0, 0, 5, 1)).axis).toBe(
      'cols',
    );
    const dated = patchStyle(state.engine.workbook.styles, 0, { numFmt: 'd/m/yyyy' });
    state.transact('x', (tx) => tx.setStyleId(sheet.id, 0, 0, dated));
    expect(
      defaultSeriesOptions(sheet, state.engine.workbook.styles, range(0, 0, 0, 5)),
    ).toMatchObject({
      axis: 'rows',
      type: 'date',
    });
  });
});
