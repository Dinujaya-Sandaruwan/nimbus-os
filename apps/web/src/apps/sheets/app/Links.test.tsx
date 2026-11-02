import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';
import { openUrl } from '@/system/open';

import { styleIdAt } from '../shared/model/styleAt';
import { getStyle } from '../shared/model/styles';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

vi.mock('@/system/open', () => ({ openUrl: vi.fn(), openPath: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
  vi.mocked(openUrl).mockClear();
});

/** A1 holds Name, A2 a formula; cells are 64 by 20 pixels from the grid's corner. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().set({ viewport: { width: 800, height: 400 } });
  store.getState().transact('Typing', (tx) => {
    tx.enter(sheetId, 0, 0, 'Name');
    tx.enter(sheetId, 1, 0, '=1+1');
  });
  const window = { id: 'test' } as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <SheetsContext.Provider value={store}>
        <SheetGrid />
        <DialogHost />
      </SheetsContext.Provider>
    </WindowContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const style = (row: number, col: number) =>
    getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), row, col));
  return { store, sheet, style, grid: screen.getByRole('grid') };
}

const ok = () => fireEvent.click(screen.getByRole('button', { name: 'OK' }));

/** Presses and lets go on a cell, as a click does. */
function click(grid: HTMLElement, row: number, col: number) {
  fireEvent.pointerDown(grid, { button: 0, clientX: col * 64 + 10, clientY: row * 20 + 10 });
  fireEvent.pointerUp(window);
}

function item(label: string): MenuAction {
  const found = useContextMenu
    .getState()
    .menu?.entries.filter(isAction)
    .find((entry) => entry.label === label);
  if (!found) throw new Error(`No menu item ${label}`);
  return found;
}

describe('links', () => {
  it('inserts a web link with Ctrl+K, styled as a hyperlink', () => {
    const { sheet, style, grid } = setup();
    fireEvent.keyDown(grid, { key: 'k', code: 'KeyK', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Insert Hyperlink' })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Text to display:').value).toBe('Name');
    fireEvent.change(screen.getByLabelText('Address:'), { target: { value: 'example.com' } });
    ok();
    expect(sheet().hyperlinks).toEqual([
      {
        range: { top: 0, left: 0, bottom: 0, right: 0 },
        address: 'http://example.com',
      },
    ]);
    expect(style(0, 0)).toMatchObject({ fontColor: { theme: 10 }, underline: 'single' });
    click(grid, 0, 0);
    expect(openUrl).toHaveBeenCalledWith('http://example.com');
  });

  it('links to a place in the workbook and goes there when clicked', () => {
    const { store, sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: 'k', code: 'KeyK', ctrlKey: true });
    fireEvent.click(screen.getByRole('tab', { name: /Place in This Document/ }));
    fireEvent.change(screen.getByLabelText('Type the cell reference:'), {
      target: { value: 'C!' },
    });
    ok();
    expect(screen.getByRole('alert').textContent).toBe('The cell reference is not valid.');
    fireEvent.change(screen.getByLabelText('Type the cell reference:'), {
      target: { value: 'c3' },
    });
    ok();
    expect(sheet().hyperlinks?.[0]?.location).toBe('Sheet1!C3');
    click(grid, 0, 0);
    expect(store.getState().selection.active).toEqual({ row: 2, col: 2 });
  });

  it('keeps a formula’s result as the text it shows', () => {
    const { store, sheet, grid } = setup();
    act(() => store.getState().select(cellSelection(1, 0)));
    fireEvent.keyDown(grid, { key: 'k', code: 'KeyK', ctrlKey: true });
    const text = screen.getByLabelText<HTMLInputElement>('Text to display:');
    expect(text.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Address:'), { target: { value: 'https://a.test/' } });
    ok();
    expect(store.getState().engine.getValue(sheet().id, 1, 0)).toBe(2);
    expect(sheet().hyperlinks).toHaveLength(1);
  });

  it('edits, opens and removes a link from the right-click menu', () => {
    const { store, sheet, style, grid } = setup();
    fireEvent.contextMenu(grid);
    act(() => item('Link').onSelect?.());
    fireEvent.change(screen.getByLabelText('Address:'), { target: { value: 'https://a.test/' } });
    ok();

    fireEvent.contextMenu(grid);
    expect(() => item('Link')).toThrow();
    act(() => item('Open Hyperlink').onSelect?.());
    expect(openUrl).toHaveBeenCalledWith('https://a.test/');

    fireEvent.contextMenu(grid);
    act(() => item('Edit Hyperlink...').onSelect?.());
    expect(screen.getByRole('dialog', { name: 'Edit Hyperlink' })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Address:').value).toBe('https://a.test/');
    fireEvent.change(screen.getByLabelText('Address:'), { target: { value: 'https://b.test/' } });
    ok();
    expect(sheet().hyperlinks?.map((link) => link.address)).toEqual(['https://b.test/']);

    fireEvent.contextMenu(grid);
    act(() => item('Remove Hyperlink').onSelect?.());
    expect(sheet().hyperlinks).toEqual([]);
    expect(style(0, 0).underline).toBe('none');
    act(() => store.getState().undo());
    expect(sheet().hyperlinks).toHaveLength(1);
  });

  it('takes the link off with Remove Link, keeping its look', () => {
    const { sheet, style, grid } = setup();
    fireEvent.keyDown(grid, { key: 'k', code: 'KeyK', metaKey: true });
    fireEvent.change(screen.getByLabelText('Address:'), { target: { value: 'https://a.test/' } });
    ok();
    fireEvent.keyDown(grid, { key: 'k', code: 'KeyK', metaKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Link' }));
    expect(sheet().hyperlinks).toEqual([]);
    expect(style(0, 0).underline).toBe('single');
  });
});
