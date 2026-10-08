import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { DeleteCommentsButton, NotesButton } from '../features/notes';
import { DEFAULT_PERMISSIONS } from '../shared/model/protection';
import { useSheetsOptions } from '../shared/store/options';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** Cells are 64 by 20 pixels from the grid's corner. */
function setup() {
  useSheetsOptions.setState({ userName: 'Ada' });
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 800, height: 400 } });
  store.getState().transact('Typing', (tx) => tx.enter(store.getState().activeSheet, 0, 0, 'Name'));
  render(
    <WindowContext.Provider value={{ id: 'test' } as WindowHandle}>
      <SheetsContext.Provider value={store}>
        <NotesButton />
        <DeleteCommentsButton />
        <SheetGrid />
      </SheetsContext.Provider>
    </WindowContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  return { store, sheet, grid: screen.getByRole('grid') };
}

const at = (row: number, col: number) => ({ clientX: col * 64 + 10, clientY: row * 20 + 10 });

function item(label: string): MenuAction {
  const found = useContextMenu
    .getState()
    .menu?.entries.filter(isAction)
    .find((entry) => entry.label === label);
  if (!found) throw new Error(`No menu item ${label}`);
  return found;
}

/** Picks an item from Review > Notes. */
function notesMenu(label: string) {
  fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
  act(() => item(label).onSelect?.());
}

/** Adds a note to the active cell with Shift+F2, typing `text`. */
function addNote(grid: HTMLElement, text: string) {
  fireEvent.keyDown(grid, { key: 'F2', shiftKey: true });
  const editor = screen.getByLabelText('Note text');
  fireEvent.change(editor, { target: { value: text } });
  fireEvent.blur(editor);
}

describe('notes', () => {
  it('adds a signed note with Shift+F2, marked in its cell and shown on hover', () => {
    const { store, sheet, grid } = setup();
    addNote(grid, 'Check this');
    expect(sheet().notes).toEqual([{ row: 0, col: 0, author: 'Ada', text: 'Check this' }]);
    expect(screen.queryByLabelText('Note text')).toBeNull();
    expect(document.querySelector('[data-note-mark]')).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();

    fireEvent.pointerMove(grid, at(0, 0));
    expect(screen.getByRole('note', { name: 'Note by Ada' }).textContent).toContain('Check this');
    fireEvent.pointerMove(grid, at(3, 3));
    expect(screen.queryByRole('note')).toBeNull();

    act(() => store.getState().undo());
    expect(sheet().notes?.[0]?.text).toBe('');
    act(() => store.getState().undo());
    expect(sheet().notes ?? []).toEqual([]);
  });

  it('edits, shows and deletes a note from the right-click menu', () => {
    const { sheet, grid } = setup();
    fireEvent.contextMenu(grid);
    expect(() => item('Delete Note')).toThrow();
    act(() => item('New Note').onSelect?.());
    fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'One' } });
    fireEvent.keyDown(screen.getByLabelText('Note text'), { key: 'Escape' });
    expect(sheet().notes?.[0]?.text).toBe('One');

    fireEvent.contextMenu(grid);
    act(() => item('Edit Note').onSelect?.());
    expect(screen.getByLabelText<HTMLTextAreaElement>('Note text').value).toBe('One');
    fireEvent.blur(screen.getByLabelText('Note text'));

    fireEvent.contextMenu(grid);
    act(() => item('Show/Hide Note').onSelect?.());
    expect(sheet().notes?.[0]?.visible).toBe(true);
    expect(screen.getByRole('note')).toBeTruthy();
    fireEvent.contextMenu(grid);
    act(() => item('Show/Hide Note').onSelect?.());
    expect(sheet().notes?.[0]?.visible).toBeUndefined();
    expect(screen.queryByRole('note')).toBeNull();

    fireEvent.contextMenu(grid);
    act(() => item('Delete Note').onSelect?.());
    expect(sheet().notes).toEqual([]);
  });

  it('steps through notes and shows them all from Review > Notes', () => {
    const { store, sheet, grid } = setup();
    for (const [row, col] of [
      [4, 1],
      [0, 2],
    ] as const) {
      act(() => store.getState().select(cellSelection(row, col)));
      addNote(grid, `At ${String(row)},${String(col)}`);
    }
    act(() => store.getState().select(cellSelection(0, 0)));

    notesMenu('Next Note');
    expect(store.getState().selection.active).toMatchObject({ row: 0, col: 2 });
    fireEvent.blur(screen.getByLabelText('Note text'));
    notesMenu('Next Note');
    expect(store.getState().selection.active).toMatchObject({ row: 4, col: 1 });
    fireEvent.blur(screen.getByLabelText('Note text'));
    notesMenu('Next Note');
    expect(store.getState().selection.active).toMatchObject({ row: 0, col: 2 });
    fireEvent.blur(screen.getByLabelText('Note text'));
    notesMenu('Previous Note');
    expect(store.getState().selection.active).toMatchObject({ row: 4, col: 1 });
    fireEvent.blur(screen.getByLabelText('Note text'));

    expect(screen.queryAllByRole('note')).toHaveLength(0);
    notesMenu('Show All Notes');
    expect(screen.getAllByRole('note')).toHaveLength(2);
    notesMenu('Show All Notes');
    expect(screen.queryAllByRole('note')).toHaveLength(0);
    expect(sheet().notes).toHaveLength(2);
  });

  it('deletes the selection’s notes with Delete, and Clear leaves the rest', () => {
    const { store, sheet, grid } = setup();
    const remove = screen.getByRole<HTMLButtonElement>('button', { name: /^Delete/ });
    expect(remove.disabled).toBe(true);
    addNote(grid, 'Gone');
    expect(remove.disabled).toBe(false);
    fireEvent.click(remove);
    expect(sheet().notes).toEqual([]);
    expect(store.getState().engine.getValue(sheet().id, 0, 0)).toBe('Name');
  });

  it('leaves notes alone on a protected sheet', () => {
    const { sheet, grid } = setup();
    addNote(grid, 'Kept');
    sheet().protection = { allow: { ...DEFAULT_PERMISSIONS } };
    fireEvent.keyDown(grid, { key: 'F2', shiftKey: true });
    expect(screen.queryByLabelText('Note text')).toBeNull();
    fireEvent.contextMenu(grid);
    expect(item('Delete Note').disabled).toBe(true);
  });
});
