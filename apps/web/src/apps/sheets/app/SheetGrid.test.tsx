import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { groupSelection } from '../features/outline/outlineCommands';
import { MAX_COLS } from '../shared/model/address';
import { getCell } from '../shared/model/cells';
import { rangeSelection } from '../shared/store/selection';
import {
  activeSheetOf,
  createSheetsStore,
  SheetsContext,
  type SheetsStore,
} from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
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

describe('writing formulas in the cell', () => {
  it('points at the cell pressed and outlines it in its colour', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: '=' });
    fireEvent.pointerDown(grid, { clientX: 70, clientY: 45, button: 0 });
    fireEvent.pointerMove(window, { clientX: 140, clientY: 65 });
    fireEvent.pointerUp(window);
    expect(store.getState().edit).toMatchObject({ text: '=B3:C4', mode: 'point' });
    expect(document.querySelectorAll('[data-ref-outline]')).toHaveLength(1);
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
    fireEvent.keyDown(editor(), { key: 'F4' });
    expect(editor().value).toBe('=$B$3:$C$4');
    fireEvent.keyDown(editor(), { key: 'Enter' });
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.formula).toBe('$B$3:$C$4');
  });

  it("says what's wrong with a formula it can't read, then selects the problem", () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: '=' });
    fireEvent.change(editor(), { target: { value: '=1+*2' } });
    fireEvent.keyDown(editor(), { key: 'Enter' });
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('problem with this formula');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const edit = store.getState().edit;
    expect(edit?.text).toBe('=1+*2');
    expect(edit && edit.selEnd > edit.selStart).toBe(true);
  });

  it('offers functions as a name is typed, then tips their arguments', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: '=' });
    fireEvent.change(editor(), { target: { value: '=SU', selectionStart: 3 } });
    expect(screen.getByRole('listbox', { name: 'Functions' })).toBeTruthy();
    fireEvent.keyDown(editor(), { key: 'Tab' });
    expect(store.getState().edit?.text).toMatch(/^=SU\w*\($/);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('tooltip').textContent).toMatch(/^SU\w*\(/);
  });
});

describe('the outline bar', () => {
  it('shows beside grouped rows, and its level and − / + buttons hide and show them', () => {
    const { store } = setup();
    expect(screen.queryByRole('group', { name: 'Row outline' })).toBeNull();
    store.getState().select(rangeSelection({ top: 1, bottom: 2, left: 0, right: MAX_COLS - 1 }));
    act(() => groupSelection(store));
    expect(screen.getByRole('group', { name: 'Row outline' })).toBeTruthy();
    const hidden = () => [...activeSheetOf(store.getState()).hiddenRows].sort();
    fireEvent.click(screen.getByRole('button', { name: 'Hide detail of rows 2 to 3' }));
    expect(hidden()).toEqual([1, 2]);
    fireEvent.click(screen.getByRole('button', { name: 'Show detail of rows 2 to 3' }));
    expect(hidden()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Show level 1 rows' }));
    expect(hidden()).toEqual([1, 2]);
    fireEvent.click(screen.getByRole('button', { name: 'Show level 2 rows' }));
    expect(hidden()).toEqual([]);
  });
});
