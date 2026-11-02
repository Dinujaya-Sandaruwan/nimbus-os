import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { ALERT } from '../../shared/store/alert';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { recommendPivots, applyRecommendation } from './definition';
import {
  draftPivot,
  insertRecommendedPivot,
  openRecommendedPivots,
  PIVOT_RECOMMENDED,
} from './insert';

function setup() {
  const store = createSheetsStore(createWorkbook());
  const id = store.getState().activeSheet;
  const rows = [
    ['Region', 'Sales'],
    ['East', '10'],
    ['East', '20'],
    ['West', '30'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((line, r) => line.forEach((text, c) => tx.enter(id, r, c, text)));
  });
  store.getState().select(cellSelection(1, 0));
  return { store, id };
}

describe('Recommended PivotTables', () => {
  it('reads the region around the active cell, or says it cannot', () => {
    const { store } = setup();
    const draft = draftPivot(store);
    expect('error' in draft).toBe(false);
    if (!('error' in draft)) {
      expect(draft.source).toEqual({
        type: 'range',
        sheet: 'Sheet1',
        range: { top: 0, left: 0, bottom: 3, right: 1 },
      });
      expect(draft.made.cache.fields.map((field) => field.name)).toEqual(['Region', 'Sales']);
    }
    openRecommendedPivots(store);
    expect(store.getState().dialog).toBe(PIVOT_RECOMMENDED);
    store.getState().set({ dialog: null });
    store.getState().select(cellSelection(20, 20));
    openRecommendedPivots(store);
    expect(store.getState().dialog).toBe(ALERT);
  });

  it('puts the layout chosen on a new sheet before the active one', () => {
    const { store, id } = setup();
    const draft = draftPivot(store);
    if ('error' in draft) throw new Error(draft.error);
    const [first] = recommendPivots(draft.made.cache);
    if (!first) throw new Error('no recommendation');
    expect(
      insertRecommendedPivot(store, draft.source, applyRecommendation(draft.made.table, first)),
    ).toBeUndefined();
    const sheet = activeSheetOf(store.getState());
    expect(sheet.id).not.toBe(id);
    expect(sheet.pivotTables?.[0]?.data).toHaveLength(1);
    const value = (row: number, col: number) =>
      store.getState().engine.getValue(sheet.id, row, col);
    expect(value(2, 0)).toBe('Row Labels');
    expect(value(3, 0)).toBe('East');
    expect(value(3, 1)).toBe(30);
  });
});
