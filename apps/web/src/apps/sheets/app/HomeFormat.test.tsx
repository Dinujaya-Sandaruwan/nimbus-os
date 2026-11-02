import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { getValue } from '../shared/model/cells';
import { styleIdAt } from '../shared/model/styleAt';
import { getStyle } from '../shared/model/styles';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const window = { id: 'test', setTitle: () => undefined } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <Sheets store={store} />
    </WindowContext.Provider>,
  );
  return { store, sheet: () => activeSheetOf(store.getState()) };
}

const styleAt = (store: SheetsStore, row: number, col: number) =>
  getStyle(
    store.getState().engine.workbook.styles,
    styleIdAt(activeSheetOf(store.getState()), row, col),
  );

describe("Home's Font, Alignment and Number groups", () => {
  it('bolds the selection, and shows the active cell bold', () => {
    const { store } = setup();
    const bold = screen.getByRole('button', { name: 'Bold' });
    expect(bold.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(bold);
    expect(styleAt(store, 0, 0).bold).toBe(true);
    expect(bold.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the font and size of the active cell, and sets a size typed in', () => {
    const { store } = setup();
    const size = screen.getByRole<HTMLInputElement>('combobox', { name: 'Font Size' });
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Font' }).value).toBe('Calibri');
    fireEvent.change(size, { target: { value: '18' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(styleAt(store, 0, 0).fontSize).toBe(18);
  });

  it('names the number format of the active cell', () => {
    const { store } = setup();
    const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Number Format' });
    expect(box.value).toBe('General');
    fireEvent.click(screen.getByRole('button', { name: 'Percent Style' }));
    expect(styleAt(store, 0, 0).numFmt).toBe('0%');
    expect(box.value).toBe('Percentage');
  });

  it('warns before Merge & Center throws values away, and merges on OK', () => {
    const { store, sheet } = setup();
    act(() => {
      store.getState().transact('Typing', (tx) => {
        tx.enter(sheet().id, 0, 0, 'Title');
        tx.enter(sheet().id, 0, 1, 'gone');
      });
      store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 0, right: 2 }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Merge & Center' }));
    expect(screen.getByText(/only keeps the upper-left value/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(sheet().merges).toHaveLength(1);
    expect(getValue(sheet(), 0, 1)).toBeNull();
    expect(styleAt(store, 0, 0).hAlign).toBe('center');
  });

  it('italicizes with Ctrl+I on the grid', () => {
    const { store } = setup();
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'i', code: 'KeyI', ctrlKey: true });
    expect(styleAt(store, 0, 0).italic).toBe(true);
  });
});
