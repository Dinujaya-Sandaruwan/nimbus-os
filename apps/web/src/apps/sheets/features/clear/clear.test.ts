import { describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { styleIdAt } from '../../shared/model/styleAt';
import { patchStyle } from '../../shared/model/styles';
import { rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { clearMenu, clearSelection } from './clear';

function setup() {
  const store = createSheetsStore();
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const bold = patchStyle(state.engine.workbook.styles, 0, { bold: true });
  state.transact('x', (tx) => {
    for (const row of [0, 1]) {
      tx.setCell(sheet.id, row, 0, row + 1);
      tx.setStyleId(sheet.id, row, 0, bold);
    }
    tx.setMerges(sheet.id, [{ top: 0, left: 1, bottom: 0, right: 2 }]);
  });
  state.select(rangeSelection({ top: 0, left: 0, bottom: 0, right: 1 }));
  return { store, sheet };
}

describe('Clear', () => {
  it('clears contents and keeps formats', () => {
    const { store, sheet } = setup();
    clearSelection(store, 'contents');
    expect(getValue(sheet, 0, 0)).toBeNull();
    expect(styleIdAt(sheet, 0, 0)).not.toBe(0);
    expect(getValue(sheet, 1, 0)).toBe(2);
  });

  it('clears formats, unmerging, and keeps contents', () => {
    const { store, sheet } = setup();
    clearSelection(store, 'formats');
    expect(getValue(sheet, 0, 0)).toBe(1);
    expect(styleIdAt(sheet, 0, 0)).toBe(0);
    expect(sheet.merges).toEqual([]);
  });

  it('clears all in one undoable step', () => {
    const { store, sheet } = setup();
    clearSelection(store, 'all');
    expect(getValue(sheet, 0, 0)).toBeNull();
    expect(styleIdAt(sheet, 0, 0)).toBe(0);
    store.getState().undo();
    expect(getValue(sheet, 0, 0)).toBe(1);
    expect(styleIdAt(sheet, 0, 0)).not.toBe(0);
  });

  it('clears hyperlinks keeping their look, or removes them with it', () => {
    const { store, sheet } = setup();
    const link = {
      range: { top: 0, left: 0, bottom: 1, right: 0 },
      address: 'https://example.com/',
    };
    store.getState().transact('x', (tx) => tx.updateSheet(sheet.id, { hyperlinks: [link] }));
    clearSelection(store, 'hyperlinks');
    expect(sheet.hyperlinks).toEqual([
      { ...link, range: { top: 1, left: 0, bottom: 1, right: 0 } },
    ]);
    expect(styleIdAt(sheet, 0, 0)).not.toBe(0);
    store.getState().undo();
    expect(sheet.hyperlinks).toEqual([link]);
    clearSelection(store, 'removeHyperlinks');
    expect(sheet.hyperlinks).toHaveLength(1);
    expect(styleIdAt(sheet, 0, 0)).toBe(0);
    expect(getValue(sheet, 0, 0)).toBe(1);
  });

  it('clears comments and notes, leaving contents and formats', () => {
    const { store, sheet } = setup();
    const note = (row: number) => ({ row, col: 0, author: 'Ada', text: 'Hi' });
    const thread = (row: number) => ({ row, col: 1, posts: [] });
    store
      .getState()
      .transact('x', (tx) =>
        tx.updateSheet(sheet.id, { notes: [note(0), note(1)], comments: [thread(0), thread(1)] }),
      );
    clearSelection(store, 'notes');
    expect(sheet.notes).toEqual([note(1)]);
    expect(sheet.comments).toEqual([thread(1)]);
    expect(getValue(sheet, 0, 0)).toBe(1);
    expect(styleIdAt(sheet, 0, 0)).not.toBe(0);
  });

  it("lists Excel's items, each one working", () => {
    const { store } = setup();
    const labels = clearMenu(store).map((entry) =>
      'label' in entry
        ? `${entry.label}${'disabled' in entry && entry.disabled ? ' (off)' : ''}`
        : '-',
    );
    expect(labels).toEqual([
      'Clear All',
      'Clear Formats',
      'Clear Contents',
      'Clear Comments and Notes',
      '-',
      'Clear Hyperlinks',
      'Remove Hyperlinks',
    ]);
  });
});
