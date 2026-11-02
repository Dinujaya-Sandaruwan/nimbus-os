import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';

import { SORT_DIALOG } from '../features/sort';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { SortFilterButton } from './SortFilterMenu';

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** Three scores under a header, with the Sort & Filter button. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    ['Score', '7', '9', '3'].forEach((text, row) => tx.enter(id, row, 0, text));
  });
  store
    .getState()
    .set({ selection: { ...store.getState().selection, active: { row: 1, col: 0 } } });
  render(
    <SheetsContext.Provider value={store}>
      <SortFilterButton />
    </SheetsContext.Provider>,
  );
  const scores = () => [1, 2, 3].map((row) => store.getState().engine.getValue(id, row, 0));
  return { store, scores };
}

/** Opens the menu and finds its entry called `label`. */
function entry(label: string): MenuAction {
  fireEvent.click(screen.getByRole('button', { name: 'Sort & Filter' }));
  const found = useContextMenu
    .getState()
    .menu?.entries.find((each): each is MenuAction => isAction(each) && each.label === label);
  if (!found) throw new Error(`No ${label} entry`);
  return found;
}

describe('Home > Sort & Filter', () => {
  it('sorts the current region A to Z and Z to A under its header', () => {
    const { scores } = setup();
    act(() => entry('Sort A to Z').onSelect?.());
    expect(scores()).toEqual([3, 7, 9]);
    act(() => entry('Sort Z to A').onSelect?.());
    expect(scores()).toEqual([9, 7, 3]);
  });

  it('opens the Sort dialog from Custom Sort', () => {
    const { store } = setup();
    act(() => entry('Custom Sort...').onSelect?.());
    expect(store.getState().dialog).toBe(SORT_DIALOG);
  });

  it('turns the filter on and off, ticked while on, with Clear and Reapply following it', () => {
    const { store } = setup();
    expect(entry('Filter').checked).toBe(false);
    expect(entry('Reapply').disabled).toBe(true);
    act(() => entry('Filter').onSelect?.());
    expect(activeSheetOf(store.getState()).autoFilter).toBeDefined();
    expect(entry('Filter').checked).toBe(true);
    expect(entry('Reapply').disabled).toBe(false);
    expect(entry('Clear').disabled).toBe(true);
    act(() => entry('Filter').onSelect?.());
    expect(activeSheetOf(store.getState()).autoFilter).toBeUndefined();
  });
});
