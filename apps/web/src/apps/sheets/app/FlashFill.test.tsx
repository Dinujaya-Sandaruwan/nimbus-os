import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { FLASH_FILL_MESSAGE, flashFillKeyDown, FlashFillButton } from '../features/datatools';
import { ALERT } from '../shared/store/alert';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

afterEach(cleanup);

/** Full names in A1:A3, the first one's first name typed in B1, B2 active. */
function setup(example = 'John') {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    ['John Smith', 'Mary Jones', 'Ann Lee'].forEach((name, row) => tx.enter(id, row, 0, name));
    if (example) tx.enter(id, 0, 1, example);
  });
  const { selection } = store.getState();
  store.getState().set({ selection: { ...selection, active: { row: 1, col: 1 } } });
  render(
    <SheetsContext.Provider value={store}>
      <FlashFillButton />
    </SheetsContext.Provider>,
  );
  const column = () => [0, 1, 2].map((row) => store.getState().engine.getValue(id, row, 1));
  return { store, column };
}

const key = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, code: 'KeyE' };

describe('Flash Fill', () => {
  it('fills the column from Data > Flash Fill, in one undoable step', () => {
    const { store, column } = setup();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Flash Fill' }));
    });
    expect(column()).toEqual(['John', 'Mary', 'Ann']);
    act(() => store.getState().undo());
    expect(column()).toEqual(['John', null, null]);
  });

  it('runs on Ctrl+E', () => {
    const { store, column } = setup();
    act(() => {
      expect(flashFillKeyDown(store, key)).toBe(true);
    });
    expect(column()).toEqual(['John', 'Mary', 'Ann']);
  });

  it('says why when there is no example to learn from', () => {
    const { store } = setup('');
    act(() => {
      flashFillKeyDown(store, key);
    });
    expect(store.getState().dialog).toBe(ALERT);
    expect(store.getState().dialogTarget).toBe(FLASH_FILL_MESSAGE);
  });
});
