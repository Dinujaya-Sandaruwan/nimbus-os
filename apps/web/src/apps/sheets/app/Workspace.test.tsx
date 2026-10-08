import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { createWorkbook } from '../shared/model/workbook';
import { createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

afterEach(cleanup);

function setup(): { store: SheetsStore; setTitle: ReturnType<typeof vi.fn> } {
  const store = createSheetsStore(createWorkbook());
  const setTitle = vi.fn();
  const window = { id: 'test', setTitle } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <Sheets store={store} />
    </WindowContext.Provider>,
  );
  return { store, setTitle };
}

const type = (store: SheetsStore, text: string) =>
  act(() => {
    const { activeSheet } = store.getState();
    store.getState().transact('Typing', (tx) => tx.enter(activeSheet, 0, 0, text));
  });

describe('Sheets window', () => {
  it("lays out Excel's ribbon tabs after File", () => {
    setup();
    const tabs = within(screen.getByRole('tablist', { name: 'Ribbon' }))
      .getAllByRole('tab')
      .map((tab) => tab.textContent);
    expect(tabs).toEqual([
      'Home',
      'Insert',
      'Page Layout',
      'Formulas',
      'Data',
      'Review',
      'View',
      'Help',
    ]);
    expect(screen.getByRole('button', { name: 'File' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(screen.getByRole('button', { name: /Remove Duplicates/ })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('undoes and redoes from the Quick Access Toolbar', () => {
    const { store, setTitle } = setup();
    const undo = () => screen.getByRole('button', { name: /^Undo/ });
    const redo = () => screen.getByRole('button', { name: /^Redo/ });
    expect(undo()).toHaveProperty('disabled', true);
    expect(redo()).toHaveProperty('disabled', true);
    expect(setTitle).toHaveBeenLastCalledWith('Book1');

    type(store, '42');
    expect(undo()).toHaveProperty('disabled', false);
    expect(setTitle).toHaveBeenLastCalledWith('Book1 — Edited');

    fireEvent.click(undo());
    const { engine, activeSheet } = store.getState();
    expect(engine.getValue(activeSheet, 0, 0)).toBeNull();
    expect(redo()).toHaveProperty('disabled', false);
    expect(setTitle).toHaveBeenLastCalledWith('Book1');

    fireEvent.click(redo());
    expect(store.getState().engine.getValue(activeSheet, 0, 0)).toBe(42);
  });

  it('undoes with Ctrl+Z outside text fields', () => {
    const { store } = setup();
    type(store, 'x');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Home' }), { key: 'z', ctrlKey: true });
    const { engine, activeSheet } = store.getState();
    expect(engine.getValue(activeSheet, 0, 0)).toBeNull();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Home' }), { key: 'y', ctrlKey: true });
    expect(store.getState().engine.getValue(activeSheet, 0, 0)).toBe('x');
  });

  it("opens File's backstage and leaves it with Escape", () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'File' }));
    const backstage = screen.getByRole('dialog', { name: 'File' });
    expect(screen.getByRole('button', { name: 'Blank workbook' })).toBeTruthy();
    fireEvent.keyDown(backstage, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'File' })).toBeNull();
  });
});

describe('sheet tabs in the window', () => {
  it('goes to the next and previous sheet with Ctrl+Page Down and Up', () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'New sheet' }));
    expect(store.getState().activeSheet).toBe(2);
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'PageUp', ctrlKey: true });
    expect(store.getState().activeSheet).toBe(1);
    fireEvent.keyDown(grid, { key: 'PageDown', ctrlKey: true });
    expect(store.getState().activeSheet).toBe(2);
  });
});
