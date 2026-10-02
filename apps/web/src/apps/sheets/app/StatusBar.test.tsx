import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction } from '@/shell/menu/types';

import { StatusBar } from '../features/status/StatusBar';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

function setup() {
  const store = createSheetsStore();
  const state = store.getState();
  state.transact('Typing', (tx) => {
    tx.enter(state.activeSheet, 0, 0, '2');
    tx.enter(state.activeSheet, 1, 0, '8');
    tx.enter(state.activeSheet, 2, 0, 'note');
  });
  render(
    <SheetsContext.Provider value={store}>
      <StatusBar />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  return store;
}

const bar = () => screen.getByRole('status', { name: 'Status Bar' });

describe('the status bar', () => {
  it('shows Ready, then the mode while a cell is typed into', () => {
    const store = setup();
    expect(bar().textContent).toContain('Ready');
    act(() =>
      store.getState().set({
        edit: {
          mode: 'point',
          sheetId: store.getState().activeSheet,
          row: 0,
          col: 1,
          text: '=',
          selStart: 1,
          selEnd: 1,
          where: 'cell',
          pointing: null,
        },
      }),
    );
    expect(bar().textContent).toContain('Point');
  });

  it('sums, counts and averages a selection of two or more cells', () => {
    const store = setup();
    expect(bar().textContent).not.toContain('Sum');
    act(() => store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 2, right: 0 })));
    expect(bar().textContent).toContain('Average: 5');
    expect(bar().textContent).toContain('Count: 3');
    expect(bar().textContent).toContain('Sum: 10');
    expect(bar().textContent).not.toContain('Maximum');
  });

  it('adds Maximum from its right-click menu', () => {
    const store = setup();
    act(() => store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 1, right: 0 })));
    fireEvent.contextMenu(bar());
    const entries = useContextMenu.getState().menu?.entries.filter(isAction) ?? [];
    const maximum = entries.find((entry) => entry.label === 'Maximum');
    expect(maximum).toMatchObject({ checked: false, shortcut: '8' });
    act(() => maximum?.onSelect?.());
    expect(bar().textContent).toContain('Maximum: 8');
  });

  it('zooms with the buttons and the Zoom dialog', () => {
    const store = setup();
    const zoom = () => activeSheetOf(store.getState()).zoom;
    fireEvent.click(screen.getByRole('button', { name: 'Zoom In' }));
    expect(zoom()).toBe(110);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom Out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom Out' }));
    expect(zoom()).toBe(90);
    fireEvent.click(screen.getByRole('button', { name: '90%' }));
    fireEvent.click(screen.getByRole('radio', { name: '200%' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(zoom()).toBe(200);
    expect(screen.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '200%');
  });
});
