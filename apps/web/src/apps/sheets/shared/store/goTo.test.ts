import { describe, expect, it } from 'vitest';

import { addSheet, createWorkbook } from '../model/workbook';

import { goToReference, nameBoxText, resolveTarget } from './goTo';
import { cellSelection } from './selection';
import { createSheetsStore } from './store';

describe('resolveTarget', () => {
  const workbook = createWorkbook();
  addSheet(workbook, 'Data');
  workbook.names.push({ name: 'Totals', formula: 'Data!$B$2:$B$9' });

  it('reads a cell, a range on another sheet and a list of cells', () => {
    expect(resolveTarget(workbook, 1, 'B2')).toEqual({
      sheetId: 1,
      ranges: [{ top: 1, left: 1, bottom: 1, right: 1 }],
    });
    expect(resolveTarget(workbook, 1, 'data!A1:C3')).toEqual({
      sheetId: 2,
      ranges: [{ top: 0, left: 0, bottom: 2, right: 2 }],
    });
    expect(resolveTarget(workbook, 1, 'A1, C3')?.ranges).toHaveLength(2);
  });

  it('follows a defined name, and finds nothing for text that is neither', () => {
    expect(resolveTarget(workbook, 1, 'totals')).toEqual({
      sheetId: 2,
      ranges: [{ top: 1, left: 1, bottom: 8, right: 1 }],
    });
    expect(resolveTarget(workbook, 1, 'Nowhere')).toBeUndefined();
    expect(resolveTarget(workbook, 1, 'Missing!A1')).toBeUndefined();
  });

  it('gives up on names that refer round to each other', () => {
    const looped = createWorkbook();
    looped.names.push({ name: 'Ping', formula: 'Pong' }, { name: 'Pong', formula: 'Ping' });
    expect(resolveTarget(looped, 1, 'Ping')).toBeUndefined();
  });
});

describe('the Name Box', () => {
  it("shows the active cell, or the selection's name when one fits it exactly", () => {
    const store = createSheetsStore();
    store.getState().select(cellSelection(4, 2));
    expect(nameBoxText(store.getState())).toBe('C5');
    store.getState().engine.workbook.names.push({ name: 'Rate', formula: 'Sheet1!$C$5' });
    expect(nameBoxText(store.getState())).toBe('Rate');
  });

  it('goes to a reference typed in', () => {
    const store = createSheetsStore();
    expect(goToReference(store, 'D10')).toBe('went');
    expect(store.getState().selection.active).toEqual({ row: 9, col: 3 });
  });

  it('names the selection with a new name, undoably', () => {
    const store = createSheetsStore();
    store.getState().select({
      ranges: [{ top: 0, left: 0, bottom: 3, right: 1 }],
      active: { row: 0, col: 0 },
      activeRange: 0,
      anchor: { row: 0, col: 0 },
    });
    expect(goToReference(store, 'Prices')).toBe('named');
    expect(store.getState().engine.workbook.names).toEqual([
      expect.objectContaining({ name: 'Prices', formula: 'Sheet1!$A$1:$B$4' }),
    ]);
    expect(nameBoxText(store.getState())).toBe('Prices');
    expect(store.getState().undoLabel).toBe('Define Name Prices');
    store.getState().undo();
    expect(store.getState().engine.workbook.names).toEqual([]);
  });

  it('refuses text that is neither a reference nor a name', () => {
    const store = createSheetsStore();
    expect(goToReference(store, '1abc')).toBe('invalid');
    expect(store.getState().engine.workbook.names).toEqual([]);
  });
});
