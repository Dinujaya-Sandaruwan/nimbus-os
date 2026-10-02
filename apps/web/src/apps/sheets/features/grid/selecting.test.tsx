import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MAX_ROWS, rangeToA1 } from '../../shared/model/address';
import { createSheetsStore, SheetsContext, type SheetsStore } from '../../shared/store/store';

import { Grid } from './Grid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const view = render(
    <SheetsContext.Provider value={store}>
      <Grid />
    </SheetsContext.Provider>,
  );
  return { store, grid: screen.getByRole('grid'), container: view.container };
}

const selected = (store: SheetsStore) =>
  store
    .getState()
    .selection.ranges.map((range) => rangeToA1(range))
    .join(',');

/** Presses at a point of the cell area, which jsdom puts at the page's top-left. */
function press(target: Element, x: number, y: number, init: PointerEventInit = {}) {
  fireEvent.pointerDown(target, { clientX: x, clientY: y, button: 0, ...init });
}

describe('selecting on the grid', () => {
  it('selects a cell, extends with Shift, adds with Ctrl and drags out a range', () => {
    const { store, grid } = setup();
    press(grid, 70, 45);
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('B3');
    press(grid, 200, 85, { shiftKey: true });
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('B3:D5');
    press(grid, 10, 150, { ctrlKey: true });
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('B3:D5,A8');
    expect(store.getState().selection.active).toEqual({ row: 7, col: 0 });

    press(grid, 10, 10);
    fireEvent.pointerMove(window, { clientX: 140, clientY: 70 });
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('A1:C4');
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
  });

  it('keeps the selection on a right-click inside it', () => {
    const { store, grid } = setup();
    press(grid, 10, 10);
    fireEvent.pointerMove(window, { clientX: 140, clientY: 70 });
    fireEvent.pointerUp(window);
    press(grid, 70, 30, { button: 2 });
    expect(selected(store)).toBe('A1:C4');
    press(grid, 300, 300, { button: 2 });
    expect(selected(store)).toBe('E16');
  });

  it('selects whole columns and rows from the headers, highlighting them', () => {
    const { store, grid, container } = setup();
    const colHeads = container.querySelector('[data-col="0"]')!.parentElement!;
    press(colHeads, 70, 5);
    fireEvent.pointerMove(window, { clientX: 140, clientY: 5 });
    fireEvent.pointerUp(window);
    expect(store.getState().selection.ranges).toEqual([
      { top: 0, bottom: MAX_ROWS - 1, left: 1, right: 2 },
    ]);
    expect(container.querySelector('[data-col="1"]')?.getAttribute('data-state')).toBe('full');
    expect(container.querySelector('[data-row="0"][data-state]')?.getAttribute('data-state')).toBe(
      'near',
    );

    const rowHeads = container.querySelector('[data-row="0"]')!.parentElement!;
    press(rowHeads, 5, 45);
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('3:3');
    press(rowHeads, 5, 85, { shiftKey: true });
    fireEvent.pointerUp(window);
    expect(selected(store)).toBe('3:5');
    expect(grid.querySelectorAll('[data-selection]').length).toBe(1);
  });

  it('moves with the keyboard, leaving keys it doesn’t use to others', () => {
    const { store, grid } = setup();
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: 'ArrowRight', shiftKey: true });
    expect(selected(store)).toBe('A2:B2');
    const typed = fireEvent.keyDown(grid, { key: 'q' });
    expect(typed).toBe(true);
  });
});
