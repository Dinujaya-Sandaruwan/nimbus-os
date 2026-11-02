import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import {
  paintSelection,
  painterState,
  startPainter,
  stopPainter,
} from '../features/clipboard/formatPainter';
import { getStyle } from '../shared/model/styles';
import { styleIdAt } from '../shared/model/styleAt';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

afterEach(() => {
  cleanup();
  stopPainter();
});

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const window = { id: 'test', setTitle: () => undefined } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <Sheets store={store} />
    </WindowContext.Provider>,
  );
  const grid = screen.getByRole('grid');
  grid.focus();
  return { store, grid };
}

const select = (store: SheetsStore, top: number, left: number, bottom = top, right = left) =>
  act(() => store.getState().select(rangeSelection({ top, left, bottom, right })));

function fontAt(store: SheetsStore, row: number, col: number) {
  const state = store.getState();
  const book = state.engine.workbook;
  return getStyle(book.styles, styleIdAt(activeSheetOf(state), row, col));
}

function boldA1(store: SheetsStore) {
  select(store, 0, 0);
  act(() => {
    store.getState().transact('Bold', (tx) => {
      tx.patchStyle(
        activeSheetOf(store.getState()).id,
        [{ top: 0, left: 0, bottom: 0, right: 0 }],
        {
          bold: true,
        },
      );
    });
  });
}

describe('Format Painter', () => {
  it('paints the next selection once, as one undo, and then turns off', () => {
    const { store } = setup();
    boldA1(store);
    act(() => {
      startPainter(store);
    });
    select(store, 2, 1, 3, 1);
    act(() => {
      paintSelection(store);
    });
    expect(fontAt(store, 2, 1).bold).toBe(true);
    expect(fontAt(store, 3, 1).bold).toBe(true);
    expect(painterState.getState().painter).toBeNull();
    act(() => {
      store.getState().undo();
    });
    expect(fontAt(store, 2, 1).bold).toBeFalsy();
  });

  it('keeps painting when locked until Esc', () => {
    const { store, grid } = setup();
    boldA1(store);
    act(() => {
      startPainter(store, true);
    });
    select(store, 4, 0);
    fireEvent.pointerDown(grid, { button: 0 });
    fireEvent.pointerUp(window);
    select(store, 5, 0);
    fireEvent.pointerDown(grid, { button: 0 });
    fireEvent.pointerUp(window);
    expect(painterState.getState().painter).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(painterState.getState().painter).toBeNull();
  });

  it('turns on from the ribbon button and off again', () => {
    const { store } = setup();
    boldA1(store);
    const button = screen.getByRole('button', { name: /Format Painter/ });
    fireEvent.click(button);
    expect(painterState.getState().painter?.locked).toBe(false);
    fireEvent.click(button);
    expect(painterState.getState().painter).toBeNull();
    fireEvent.doubleClick(button);
    expect(painterState.getState().painter?.locked).toBe(true);
  });
});
