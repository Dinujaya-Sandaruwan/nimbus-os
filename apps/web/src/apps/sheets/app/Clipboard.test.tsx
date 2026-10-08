import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { clearClip } from '../features/clipboard/clip';
import { getCell, getValue } from '../shared/model/cells';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

afterEach(() => {
  cleanup();
  clearClip();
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
  return { store, grid, sheet: () => activeSheetOf(store.getState()) };
}

const select = (store: SheetsStore, top: number, left: number, bottom = top, right = left) =>
  act(() => store.getState().select(rangeSelection({ top, left, bottom, right })));

/** A clipboard event's data, as the browser hands it over. */
function clipboardData(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    clipboardData: {
      getData: (type: string) => data.get(type) ?? '',
      setData: (type: string, value: string) => data.set(type, value),
    },
  };
}

describe('the clipboard on the grid', () => {
  it('copies the selection as text and a table, and pastes it with references shifted', () => {
    const { store, grid, sheet } = setup();
    act(() =>
      store.getState().transact('Typing', (tx) => {
        tx.enter(sheet().id, 0, 0, '2');
        tx.enter(sheet().id, 0, 1, '=A1*3');
      }),
    );
    select(store, 0, 0, 0, 1);
    const copied = clipboardData();
    fireEvent.copy(grid, { clipboardData: copied.clipboardData });
    expect(copied.data.get('text/plain')).toBe('2\t6\r\n');
    expect(copied.data.get('text/html')).toContain('<table');
    expect(document.querySelector('[data-copy-ants]')).not.toBeNull();

    select(store, 3, 2);
    fireEvent.paste(grid, {
      clipboardData: clipboardData(Object.fromEntries(copied.data)).clipboardData,
    });
    expect(getCell(sheet(), 3, 3)?.formula).toBe('C4*3');
    expect(getValue(sheet(), 3, 3)).toBe(6);
    // Copy mode lasts through a paste, and Esc ends it.
    expect(document.querySelector('[data-copy-ants]')).not.toBeNull();
    fireEvent.keyDown(grid, { key: 'Escape' });
    expect(document.querySelector('[data-copy-ants]')).toBeNull();
  });

  it('moves cut cells with Enter, and references to them follow', () => {
    const { store, grid, sheet } = setup();
    act(() =>
      store.getState().transact('Typing', (tx) => {
        tx.enter(sheet().id, 0, 0, '5');
        tx.enter(sheet().id, 0, 2, '=A1+1');
      }),
    );
    select(store, 0, 0);
    fireEvent.cut(grid, { clipboardData: clipboardData().clipboardData });
    select(store, 4, 0);
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(getValue(sheet(), 0, 0)).toBeNull();
    expect(getValue(sheet(), 4, 0)).toBe(5);
    expect(getCell(sheet(), 0, 2)?.formula).toBe('A5+1');
    expect(document.querySelector('[data-copy-ants]')).toBeNull();
  });

  it('pastes text from another app as if typed', () => {
    const { store, grid, sheet } = setup();
    select(store, 1, 1);
    fireEvent.paste(grid, {
      clipboardData: clipboardData({ 'text/plain': '1\t2\r\nTotal\t=B2+C2\r\n' }).clipboardData,
    });
    expect(getValue(sheet(), 1, 2)).toBe(2);
    expect(getValue(sheet(), 2, 1)).toBe('Total');
    expect(getValue(sheet(), 2, 2)).toBe(3);
    expect(store.getState().undoLabel).toBe('Paste');
  });

  it('refuses to paste over part of a merged cell, in Excel’s words', () => {
    const { store, grid, sheet } = setup();
    act(() =>
      store
        .getState()
        .transact('Merge', (tx) =>
          tx.setMerges(sheet().id, [{ top: 5, left: 0, bottom: 5, right: 1 }]),
        ),
    );
    select(store, 5, 1);
    fireEvent.paste(grid, { clipboardData: clipboardData({ 'text/plain': 'a\tb' }).clipboardData });
    expect(screen.getByText("We can't do that to a merged cell.")).toBeTruthy();
  });

  it('copies and pastes from the ribbon', () => {
    const { store, sheet } = setup();
    act(() => store.getState().transact('Typing', (tx) => tx.enter(sheet().id, 0, 0, 'x')));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    select(store, 2, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
    expect(getValue(sheet(), 2, 2)).toBe('x');
  });
});
