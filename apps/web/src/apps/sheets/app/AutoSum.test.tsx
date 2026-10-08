import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { cellSelection } from '../shared/store/selection';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

describe('AutoSum on the grid', () => {
  it('starts a total with Alt+=', () => {
    const store = createSheetsStore();
    store.getState().set({ viewport: { width: 640, height: 400 } });
    render(
      <SheetsContext.Provider value={store}>
        <SheetGrid />
      </SheetsContext.Provider>,
    );
    const id = store.getState().activeSheet;
    act(() => {
      store.getState().transact('x', (tx) => tx.enter(id, 0, 0, '5'));
      store.getState().select(cellSelection(1, 0));
    });
    fireEvent.keyDown(screen.getByRole('grid'), { key: '=', code: 'Equal', altKey: true });
    expect(store.getState().edit?.text).toBe('=SUM(A1)');
  });
});
