import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { FormulaBar } from '../features/formulaBar/FormulaBar';
import { getCell } from '../shared/model/cells';
import { DEFAULT_PERMISSIONS } from '../shared/model/protection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <FormulaBar />
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  return { store, grid: screen.getByRole('grid') };
}

const bar = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Formula Bar' });
const nameBox = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Name Box' });

describe('the formula bar', () => {
  it('keeps a Hidden cell’s formula to itself on a protected sheet', () => {
    const { store, grid } = setup();
    const state = store.getState();
    act(() =>
      state.transact('Typing', (tx) => {
        tx.enter(state.activeSheet, 0, 0, '=6*7');
        tx.enter(state.activeSheet, 1, 0, '=1+1');
        tx.patchStyle(state.activeSheet, [{ top: 0, left: 0, bottom: 0, right: 0 }], {
          hidden: true,
        });
      }),
    );
    expect(bar().value).toBe('=6*7');
    activeSheetOf(store.getState()).protection = { allow: { ...DEFAULT_PERMISSIONS } };
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(bar().value).toBe('=1+1');
    fireEvent.keyDown(grid, { key: 'ArrowUp' });
    expect(bar().value).toBe('');
  });

  it("shows the active cell's formula as written", () => {
    const { store } = setup();
    const state = store.getState();
    act(() =>
      state.transact('Typing', (tx) => {
        tx.enter(state.activeSheet, 0, 0, '2');
        tx.enter(state.activeSheet, 0, 1, '=A1*3');
      }),
    );
    expect(bar().value).toBe('2');
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'ArrowRight' });
    expect(bar().value).toBe('=A1*3');
  });

  it('edits the cell from the bar, and Enter puts the entry in it', () => {
    const { store } = setup();
    fireEvent.focus(bar());
    expect(store.getState().edit).toMatchObject({ mode: 'edit', where: 'bar' });
    fireEvent.change(bar(), { target: { value: '=6*7' } });
    // The cell shows what's typed in the bar as it's typed.
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Edit cell/ }).value).toBe(
      '=6*7',
    );
    fireEvent.keyDown(bar(), { key: 'Enter' });
    expect(store.getState().edit).toBeNull();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.value).toBe(42);
  });

  it('cancels and enters with its buttons, which only work while editing', () => {
    const { store, grid } = setup();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveProperty('disabled', true);
    fireEvent.keyDown(grid, { key: 'x' });
    expect(cancel).toHaveProperty('disabled', false);
    fireEvent.click(cancel);
    expect(store.getState().edit).toBeNull();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)).toBeUndefined();
    fireEvent.keyDown(grid, { key: 'y' });
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.value).toBe('y');
    // Enter from the bar stays on the cell, as Excel's button does.
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
  });

  it('starts a formula from Insert Function', () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Insert Function' }));
    expect(store.getState().edit).toMatchObject({ text: '=', where: 'bar' });
  });
});

describe('the Name Box', () => {
  it('shows the active cell and goes where a reference typed in says', () => {
    const { store } = setup();
    expect(nameBox().value).toBe('A1');
    fireEvent.focus(nameBox());
    fireEvent.change(nameBox(), { target: { value: 'c5' } });
    fireEvent.keyDown(nameBox(), { key: 'Enter' });
    expect(store.getState().selection.active).toEqual({ row: 4, col: 2 });
    expect(nameBox().value).toBe('C5');
  });

  it('says so when what is typed is neither a reference nor a name', () => {
    setup();
    fireEvent.focus(nameBox());
    fireEvent.change(nameBox(), { target: { value: '1abc' } });
    fireEvent.keyDown(nameBox(), { key: 'Enter' });
    expect(screen.getByRole('dialog').textContent).toContain('valid reference');
  });
});
