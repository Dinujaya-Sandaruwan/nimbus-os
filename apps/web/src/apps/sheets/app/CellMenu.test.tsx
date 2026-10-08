import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction, type MenuEntry } from '@/shell/menu/types';

import { startEdit } from '../shared/store/editing';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  // jsdom has no scrolling; Format Cells scrolls its lists.
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** A1:B5: a header row of Name and Fruit over four rows. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().set({ viewport: { width: 800, height: 400 } });
  store.getState().transact('Typing', (tx) => {
    [
      ['Name', 'Fruit'],
      ['Ada', 'Pear'],
      ['Grace', 'Apple'],
      ['Alan', 'Pear'],
      ['Edsger', 'Fig'],
    ].forEach((line, row) => line.forEach((text, col) => tx.enter(sheetId, row, col, text)));
  });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const value = (row: number, col: number) => store.getState().engine.getValue(sheetId, row, col);
  return { store, value, grid: screen.getByRole('grid') };
}

const labels = (entries: readonly MenuEntry[] | undefined) =>
  (entries ?? []).map((entry) => (isAction(entry) ? entry.label : '-'));

function item(path: string): MenuAction {
  let entries = useContextMenu.getState().menu?.entries;
  let found: MenuAction | undefined;
  for (const label of path.split(' > ')) {
    found = entries?.filter(isAction).find((entry) => entry.label === label);
    entries = found?.submenu;
  }
  if (!found) throw new Error(`No menu item ${path}`);
  return found;
}

const choose = (path: string) => act(() => item(path).onSelect?.());

describe('the cells’ right-click menu', () => {
  it('offers Excel’s entries in Excel’s order', () => {
    const { grid } = setup();
    fireEvent.contextMenu(grid);
    expect(labels(useContextMenu.getState().menu?.entries)).toEqual([
      'Cut',
      'Copy',
      'Paste Options',
      'Paste Special...',
      '-',
      'Insert...',
      'Delete...',
      'Clear Contents',
      '-',
      'Filter',
      'Sort',
      '-',
      'New Comment',
      'New Note',
      '-',
      'Format Cells...',
      'Define Name...',
      'Link',
    ]);
    expect(item('Paste Special...').disabled).toBe(true);
  });

  it('stays out of the way while a cell is being edited', () => {
    const { store, grid } = setup();
    act(() => {
      startEdit(store);
    });
    fireEvent.contextMenu(grid);
    expect(useContextMenu.getState().menu).toBeNull();
  });

  it('clears contents and opens Insert, Format Cells and New Name', () => {
    const { store, value, grid } = setup();
    act(() => store.getState().select(cellSelection(1, 0)));
    fireEvent.contextMenu(grid);
    choose('Clear Contents');
    expect(value(1, 0)).toBeNull();
    choose('Insert...');
    expect(screen.getByRole('dialog', { name: 'Insert' })).toBeDefined();
    choose('Format Cells...');
    expect(screen.getByRole('dialog', { name: 'Format Cells' })).toBeDefined();
    choose('Define Name...');
    expect(screen.getByRole('dialog', { name: 'New Name' })).toBeDefined();
  });

  it('filters by the selected cell’s value, turning AutoFilter on', () => {
    const { store, grid } = setup();
    act(() => store.getState().select(cellSelection(1, 1)));
    fireEvent.contextMenu(grid);
    expect(item('Filter > Reapply').disabled).toBe(true);
    choose('Filter > Filter by Selected Cell’s Value');
    const sheet = activeSheetOf(store.getState());
    expect(sheet.autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 4, right: 1 });
    expect([...sheet.hiddenRows].sort()).toEqual([2, 4]);
    expect(store.getState().undoLabel).toBe('Filter');
  });

  it('sorts by the active cell’s column, the header row with the rest when all is text', () => {
    const { store, value, grid } = setup();
    act(() => store.getState().select(cellSelection(1, 1)));
    fireEvent.contextMenu(grid);
    choose('Sort > Sort A to Z');
    expect([0, 1, 2, 3, 4].map((row) => value(row, 1))).toEqual([
      'Apple',
      'Fig',
      'Fruit',
      'Pear',
      'Pear',
    ]);
  });
});

describe('the headers’ right-click menu', () => {
  it('has the clipboard and Format Cells too', () => {
    const { grid } = setup();
    const strip = screen.getByText('A').parentElement?.parentElement;
    if (!strip) throw new Error('No header strip');
    fireEvent.contextMenu(strip, { clientX: 20, clientY: 5 });
    expect(labels(useContextMenu.getState().menu?.entries)).toEqual([
      'Cut',
      'Copy',
      'Paste Options',
      'Paste Special...',
      '-',
      'Insert',
      'Delete',
      'Clear Contents',
      '-',
      'Format Cells...',
      '-',
      'Column Width...',
      'Hide',
      'Unhide',
    ]);
    expect(grid).toBeDefined();
  });
});
