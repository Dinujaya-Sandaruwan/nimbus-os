import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction } from '@/shell/menu/types';

import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** The header strip a header's text sits in, through the pane holding it. */
function strip(text: string): HTMLElement {
  const strip = screen.getByText(text).parentElement?.parentElement;
  if (!strip) throw new Error('No header strip');
  return strip;
}

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 800, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  // Without layout, the strips sit at 0,0: a pointer's x is its place along them.
  const colStrip = strip('A');
  const rowStrip = strip('1');
  return { store, sheet: () => activeSheetOf(store.getState()), colStrip, rowStrip };
}

const menuItem = (label: string) =>
  useContextMenu
    .getState()
    .menu?.entries.filter(isAction)
    .find((entry) => entry.label === label);

describe('sizing columns and rows', () => {
  it("drags a column's right edge to widen it, in one undoable step", () => {
    const { store, sheet, colStrip } = setup();
    fireEvent.pointerDown(colStrip, { button: 0, clientX: 62, clientY: 5 });
    fireEvent.pointerMove(window, { clientX: 110, clientY: 5 });
    expect(screen.getByRole('tooltip').textContent).toBe('Width: 15.00 (110 pixels)');
    fireEvent.pointerUp(window, { clientX: 110, clientY: 5 });
    expect(sheet().colWidths.get(0)).toBe(110);
    expect(screen.queryByRole('tooltip')).toBeNull();
    // The press didn't select column A.
    expect(store.getState().selection.ranges[0]?.bottom).toBe(0);
    act(() => store.getState().undo());
    expect(sheet().colWidths.has(0)).toBe(false);
  });

  it('hides a row dragged shut', () => {
    const { sheet, rowStrip } = setup();
    fireEvent.pointerDown(rowStrip, { button: 0, clientX: 5, clientY: 39 });
    fireEvent.pointerMove(window, { clientX: 5, clientY: 10 });
    fireEvent.pointerUp(window, { clientX: 5, clientY: 10 });
    expect(sheet().hiddenRows.has(1)).toBe(true);
  });

  it('AutoFits a column on a double-click of its edge', () => {
    const { store, sheet, colStrip } = setup();
    const state = store.getState();
    act(() =>
      state.transact('Typing', (tx) =>
        tx.enter(state.activeSheet, 3, 1, 'a much longer label here'),
      ),
    );
    fireEvent.doubleClick(colStrip, { clientX: 127, clientY: 5 });
    expect(sheet().colWidths.get(1)).toBeGreaterThan(64);
  });

  it('hides and unhides columns from the header menu', () => {
    const { sheet, colStrip } = setup();
    fireEvent.pointerDown(colStrip, { button: 0, clientX: 140, clientY: 5 });
    fireEvent.pointerUp(window);
    fireEvent.contextMenu(colStrip, { clientX: 140, clientY: 5 });
    expect(menuItem('Unhide')?.disabled).toBe(true);
    act(() => menuItem('Hide')?.onSelect?.());
    expect(sheet().hiddenCols.has(2)).toBe(true);
    fireEvent.contextMenu(colStrip, { clientX: 140, clientY: 5 });
    act(() => menuItem('Unhide')?.onSelect?.());
    expect(sheet().hiddenCols.size).toBe(0);
  });

  it('hides columns with Ctrl+0 and sets a width from Column Width', () => {
    const { sheet, colStrip } = setup();
    fireEvent.keyDown(screen.getByRole('grid'), { key: '0', code: 'Digit0', ctrlKey: true });
    expect(sheet().hiddenCols.has(0)).toBe(true);
    fireEvent.keyDown(screen.getByRole('grid'), {
      key: ')',
      code: 'Digit0',
      ctrlKey: true,
      shiftKey: true,
    });
    expect(sheet().hiddenCols.size).toBe(0);
    fireEvent.contextMenu(colStrip, { clientX: 20, clientY: 5 });
    act(() => menuItem('Column Width...')?.onSelect?.());
    const field = screen.getByLabelText('Column width:');
    expect((field as HTMLInputElement).value).toBe('8.43');
    fireEvent.change(field, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(sheet().colWidths.get(0)).toBe(145);
  });
});
