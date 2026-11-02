import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../model/workbook';

import { createSheetsStore } from './store';

describe('defining names', () => {
  it('defines, replaces and deletes names undoably', () => {
    const store = createSheetsStore(createWorkbook());
    const sheetId = store.getState().activeSheet;
    const value = () => store.getState().engine.getValue(sheetId, 0, 1);
    const names = () => store.getState().engine.workbook.names.map((name) => name.formula);
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 1, '=Rate*2'));
    store.getState().transact('Define Name', (tx) => tx.defineName({ name: 'Rate', formula: '3' }));
    expect(value()).toBe(6);
    store.getState().transact('Edit Name', (tx) => tx.defineName({ name: 'RATE', formula: '5' }));
    expect(value()).toBe(10);
    expect(names()).toEqual(['5']);
    store.getState().undo();
    expect(value()).toBe(6);
    expect(names()).toEqual(['3']);
    store.getState().transact('Delete Name', (tx) => tx.deleteName('rate'));
    expect(value()).toEqual({ error: '#NAME?' });
    store.getState().undo();
    expect(value()).toBe(6);
    store.getState().undo();
    expect(names()).toEqual([]);
    store.getState().redo();
    expect(value()).toBe(6);
  });
});
