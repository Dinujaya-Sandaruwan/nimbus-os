import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getCell } from '../shared/model/cells';
import {
  activeSheetOf,
  createSheetsStore,
  SheetsContext,
  type SheetsStore,
} from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
    </SheetsContext.Provider>,
  );
  return { store, grid: screen.getByRole('grid') };
}

const valueAt = (store: SheetsStore, row: number, col: number) =>
  getCell(activeSheetOf(store.getState()), row, col)?.value;

const editor = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Edit cell/ });

describe('editing in the cell', () => {
  it('starts with the key typed and puts the entry in the cell on Enter', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: '4' });
    expect(editor().value).toBe('4');
    fireEvent.change(editor(), { target: { value: '42' } });
    fireEvent.keyDown(editor(), { key: 'Enter' });
    expect(valueAt(store, 0, 0)).toBe(42);
    expect(screen.queryByRole('textbox', { name: /Edit cell/ })).toBeNull();
    expect(store.getState().selection.active).toEqual({ row: 1, col: 0 });
  });

  it('leaves the cell alone on Escape', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: 'x' });
    fireEvent.keyDown(editor(), { key: 'Escape' });
    expect(valueAt(store, 0, 0)).toBeUndefined();
    expect(store.getState().edit).toBeNull();
  });

  it('edits what is there with F2 or a double-click, and keeps arrows in the text', () => {
    const { store, grid } = setup();
    const state = store.getState();
    state.transact('Typing', (tx) => tx.enter(state.activeSheet, 0, 0, 'abc'));
    fireEvent.keyDown(grid, { key: 'F2' });
    expect(editor().value).toBe('abc');
    expect(store.getState().edit?.mode).toBe('edit');
    fireEvent.keyDown(editor(), { key: 'ArrowDown' });
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
    fireEvent.keyDown(editor(), { key: 'Escape' });

    fireEvent.doubleClick(grid);
    expect(editor().value).toBe('abc');
  });

  it('moves on with an arrow in Enter mode, and Alt+Enter starts a new line', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: 'a' });
    fireEvent.keyDown(editor(), { key: 'Enter', altKey: true });
    expect(store.getState().edit?.text).toBe('a\n');
    expect(store.getState().edit?.selStart).toBe(2);
    fireEvent.keyDown(editor(), { key: 'ArrowRight' });
    expect(valueAt(store, 0, 0)).toBe('a\n');
    expect(store.getState().selection.active).toEqual({ row: 0, col: 1 });
  });

  it('clears the selection with Delete', () => {
    const { store, grid } = setup();
    const state = store.getState();
    state.transact('Typing', (tx) => tx.enter(state.activeSheet, 0, 0, '1'));
    fireEvent.keyDown(grid, { key: 'Delete' });
    expect(valueAt(store, 0, 0)).toBeUndefined();
  });
});
