import { describe, expect, it, vi } from 'vitest';

import { getCell } from '../model/cells';

import type { Entry } from './edit';
import { startEdit } from './editing';
import { finishEdit } from './editKeys';
import { activeSheetOf, createSheetsStore } from './store';

const down = { key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

describe('finishEdit', () => {
  it('asks checkEntry first, holding the edit when it says no', () => {
    const store = createSheetsStore();
    const check = vi.fn((entry: Entry) => entry.text !== '=SUM(1');
    store.getState().set({ checkEntry: check });
    startEdit(store, { text: '=SUM(1' });
    expect(finishEdit(store, down)).toBe(true);
    expect(check).toHaveBeenLastCalledWith({
      sheetId: store.getState().activeSheet,
      row: 0,
      col: 0,
      text: '=SUM(1)',
      move: down,
      fill: false,
    });
    expect(store.getState().selection.active).toEqual({ row: 1, col: 0 });

    check.mockReturnValue(false);
    startEdit(store, { text: 'no' });
    expect(finishEdit(store, down)).toBe(false);
    expect(store.getState().edit?.text).toBe('no');
    expect(store.getState().selection.active).toEqual({ row: 1, col: 0 });

    expect(finishEdit(store, null, { unchecked: true })).toBe(true);
    expect(getCell(activeSheetOf(store.getState()), 1, 0)?.value).toBe('no');
  });
});
