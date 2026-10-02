import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { clearClip, copySelection, liveClip, pasteClip } from '../features/clipboard/clip';
import { getCell, getValue } from '../shared/model/cells';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

beforeAll(() => {
  // jsdom has none; the Paste menu's popover watches its size with one.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    },
  );
});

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
  const sheet = () => activeSheetOf(store.getState());
  act(() =>
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheet().id, 0, 0, '2');
      tx.enter(sheet().id, 1, 0, '=A1*5');
      tx.enter(sheet().id, 4, 0, '100');
      tx.enter(sheet().id, 5, 0, '100');
    }),
  );
  return { store, grid, sheet };
}

const select = (store: SheetsStore, top: number, left: number, bottom = top, right = left) =>
  act(() => store.getState().select(rangeSelection({ top, left, bottom, right })));

describe('Paste Special', () => {
  it('opens with Ctrl+Alt+V and pastes values added to what is there', () => {
    const { store, grid, sheet } = setup();
    select(store, 0, 0, 1, 0);
    act(() => void copySelection(store));
    select(store, 4, 0);
    fireEvent.keyDown(grid, { key: 'v', code: 'KeyV', ctrlKey: true, altKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Paste Special' });
    fireEvent.click(screen.getByLabelText('Values'));
    fireEvent.click(screen.getByLabelText('Add'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dialog.isConnected).toBe(false);
    expect(getValue(sheet(), 4, 0)).toBe(102);
    expect(getValue(sheet(), 5, 0)).toBe(110);
    expect(getCell(sheet(), 5, 0)?.formula).toBeUndefined();
  });

  it('pastes links to the copied cells', () => {
    const { store, grid, sheet } = setup();
    select(store, 0, 0);
    act(() => void copySelection(store));
    select(store, 2, 2);
    fireEvent.keyDown(grid, { key: 'v', code: 'KeyV', ctrlKey: true, altKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Paste Link' }));
    expect(getCell(sheet(), 2, 2)?.formula).toBe('$A$1');
  });

  it('greys operations out for choices that paste no contents', () => {
    const { store, grid } = setup();
    select(store, 0, 0);
    act(() => void copySelection(store));
    fireEvent.keyDown(grid, { key: 'v', code: 'KeyV', ctrlKey: true, altKey: true });
    fireEvent.click(screen.getByLabelText('Formats'));
    expect(screen.getByLabelText('Multiply')).toHaveProperty('disabled', true);
  });

  it("doesn't open after a cut", () => {
    const { store, grid } = setup();
    select(store, 0, 0);
    act(() => void copySelection(store, true));
    fireEvent.keyDown(grid, { key: 'v', code: 'KeyV', ctrlKey: true, altKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the Paste menu and Paste Options', () => {
  it('pastes values from the Paste menu', async () => {
    const { store, sheet } = setup();
    select(store, 0, 0, 1, 0);
    act(() => void copySelection(store));
    select(store, 0, 3);
    fireEvent.click(screen.getByRole('button', { name: 'Paste options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Values' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getValue(sheet(), 1, 3)).toBe(10);
    expect(getCell(sheet(), 1, 3)?.formula).toBeUndefined();
  });

  it('pastes again another way from Paste Options, keeping copy mode', () => {
    const { store, sheet } = setup();
    select(store, 0, 0, 1, 0);
    const clip = copySelection(store);
    select(store, 0, 3);
    act(() => {
      if (clip) pasteClip(store, clip);
    });
    expect(getCell(sheet(), 1, 3)?.formula).toBe('D1*5');
    fireEvent.click(screen.getByRole('button', { name: 'Paste Options' }));
    expect(screen.getByRole('menuitem', { name: 'Paste' }).getAttribute('aria-current')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Transpose' }));
    expect(getValue(sheet(), 0, 3)).toBe(2);
    expect(getCell(sheet(), 0, 4)?.formula).toBe('D1*5');
    expect(getCell(sheet(), 1, 3)).toBeUndefined();
    expect(liveClip()).not.toBeNull();
    // One undo takes the paste away.
    act(() => store.getState().undo());
    expect(getCell(sheet(), 0, 3)).toBeUndefined();
  });

  it('goes once anything else changes', () => {
    const { store, sheet } = setup();
    select(store, 0, 0);
    const clip = copySelection(store);
    select(store, 0, 3);
    act(() => {
      if (clip) pasteClip(store, clip);
    });
    expect(screen.queryByRole('button', { name: 'Paste Options' })).not.toBeNull();
    act(() => store.getState().transact('Typing', (tx) => tx.enter(sheet().id, 9, 9, 'x')));
    expect(screen.queryByRole('button', { name: 'Paste Options' })).toBeNull();
  });
});
