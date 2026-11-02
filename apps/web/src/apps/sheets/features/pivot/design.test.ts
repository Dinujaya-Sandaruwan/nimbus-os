import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { selectedPivot } from './commands';
import { addField } from './definition';
import {
  setBlankRows,
  setGrandTotals,
  setPivotStyle,
  setReportLayout,
  setStyleOption,
  setSubtotals,
  subtotalPlacement,
} from './design';
import { draftPivot, insertRecommendedPivot } from './insert';

/** Sum of Sales by Region then Rep, at A3 of a new sheet. */
function setup() {
  const store = createSheetsStore(createWorkbook());
  const source = store.getState().activeSheet;
  const rows = [
    ['Region', 'Rep', 'Sales'],
    ['East', 'Ann', '10'],
    ['East', 'Bo', '20'],
    ['West', 'Cy', '30'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((line, r) => line.forEach((text, c) => tx.enter(source, r, c, text)));
  });
  store.getState().select(cellSelection(1, 0));
  const draft = draftPivot(store);
  if ('error' in draft) throw new Error(draft.error);
  const { cache, table } = draft.made;
  const built = addField(
    cache,
    addField(cache, addField(cache, table, 0, 'rows'), 1, 'rows'),
    2,
    'data',
  );
  insertRecommendedPivot(store, draft.source, built);
  store.getState().select(cellSelection(3, 0));
  const id = activeSheetOf(store.getState()).id;
  const value = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  const pivot = () => {
    const hit = selectedPivot(store.getState());
    if (!hit) throw new Error('no table');
    return hit.table;
  };
  return { store, value, pivot };
}

describe('PivotTable Design', () => {
  it('moves subtotals to the bottom of each group, or hides them', () => {
    const { store, value, pivot } = setup();
    expect(subtotalPlacement(pivot())).toBe('top');
    expect([value(3, 0), value(3, 1)]).toEqual(['East', 30]);
    setSubtotals(store, 'bottom');
    expect(subtotalPlacement(pivot())).toBe('bottom');
    expect(value(3, 1)).toBeNull();
    expect(value(6, 1)).toBe(30);
    setSubtotals(store, 'none');
    expect(subtotalPlacement(pivot())).toBe('none');
    expect(pivot().fields.every((field) => field.subtotals === 'none')).toBe(true);
    store.getState().undo();
    expect(subtotalPlacement(pivot())).toBe('bottom');
  });

  it('turns grand totals off and lays fields out in tabular form', () => {
    const { store, value, pivot } = setup();
    setGrandTotals(store, { rows: false, cols: false });
    expect([pivot().rowGrandTotals, pivot().colGrandTotals]).toEqual([false, false]);
    setReportLayout(store, 'tabular');
    expect(pivot().fields.every((field) => field.layout === 'tabular')).toBe(true);
    expect([value(2, 0), value(2, 1)]).toEqual(['Region', 'Rep']);
    setBlankRows(store, true);
    expect(pivot().fields.every((field) => field.blankRow)).toBe(true);
  });

  it('sets the style and its options', () => {
    const { store, pivot } = setup();
    setPivotStyle(store, 'PivotStyleMedium9');
    setStyleOption(store, 'rowStripes', true);
    expect(pivot().style).toMatchObject({ name: 'PivotStyleMedium9', rowStripes: true });
    setPivotStyle(store, '');
    expect(pivot().style.name).toBe('');
  });
});
