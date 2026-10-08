import { describe, expect, it } from 'vitest';

import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { moveBreak } from './pageBreaks';

describe('moving page breaks', () => {
  it('turns a break into a manual one where it is dropped, undoably', () => {
    const store = createSheetsStore();
    moveBreak(store, 'rows', 45, 30);
    const sheet = () => activeSheetOf(store.getState());
    expect(sheet().pageBreaks).toEqual({ rows: [30], cols: [] });
    moveBreak(store, 'rows', 30, 20);
    expect(sheet().pageBreaks).toEqual({ rows: [20], cols: [] });
    expect(store.getState().undoLabel).toBe('Move Page Break');
    store.getState().undo();
    expect(sheet().pageBreaks).toEqual({ rows: [30], cols: [] });
  });

  it('removes a break dragged off the page', () => {
    const store = createSheetsStore();
    moveBreak(store, 'cols', 10, 4);
    moveBreak(store, 'cols', 4, null);
    expect(activeSheetOf(store.getState()).pageBreaks).toBeUndefined();
  });
});
