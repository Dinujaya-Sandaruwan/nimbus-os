import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getValue } from '../shared/model/cells';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

describe('dragging the fill handle', () => {
  it('fills the cells it is dragged over', () => {
    const store = createSheetsStore();
    store.getState().set({ viewport: { width: 640, height: 400 } });
    const { container } = render(
      <SheetsContext.Provider value={store}>
        <SheetGrid />
      </SheetsContext.Provider>,
    );
    const sheet = activeSheetOf(store.getState());
    act(() => {
      store.getState().transact('x', (tx) => {
        tx.setCell(sheet.id, 0, 0, 1);
        tx.setCell(sheet.id, 1, 0, 2);
      });
      store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 1, right: 0 }));
    });
    const handle = container.querySelector('[data-fill-handle]');
    if (!handle) throw new Error('no fill handle');
    const y = (row: number) => row * 20 + 10;
    fireEvent.pointerDown(handle, { button: 0, clientX: 10, clientY: y(1) });
    fireEvent.pointerMove(window, { clientX: 10, clientY: y(4) });
    expect(container.querySelector('[data-fill-preview]')).not.toBeNull();
    fireEvent.pointerUp(window, { clientX: 10, clientY: y(4) });
    expect([2, 3, 4].map((row) => getValue(sheet, row, 0))).toEqual([3, 4, 5]);
    expect(container.querySelector('[data-fill-preview]')).toBeNull();
  });
});
