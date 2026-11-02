import { createStore, useStore, type StoreApi } from 'zustand';

import type { CellRef } from '../../shared/model/address';
import { commentAt } from '../../shared/model/comment';
import { noteAt, notesInOrder, type Note } from '../../shared/model/note';
import { sheetForbids } from '../../shared/model/protection';
import { rangesContain } from '../../shared/model/rangeList';
import { clearNotes } from '../../shared/store/clearing';
import { authorName } from '../../shared/store/options';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, type Sheets, type SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

/** A note's cell on a sheet. */
export interface NotePlace extends CellRef {
  sheetId: number;
}

/**
 * What the notes show beside a window's grid, kept beside its store: the
 * cell the pointer rests on, the note being typed in, and Show All Notes.
 */
interface NotesView {
  hover: NotePlace | null;
  editing: NotePlace | null;
  showAll: boolean;
}

const views = new WeakMap<SheetsStore, StoreApi<NotesView>>();

export function notesView(store: SheetsStore): StoreApi<NotesView> {
  let found = views.get(store);
  if (!found) {
    found = createStore<NotesView>()(() => ({ hover: null, editing: null, showAll: false }));
    views.set(store, found);
  }
  return found;
}

export function useNotesView<T>(store: SheetsStore, pick: (view: NotesView) => T): T {
  return useStore(notesView(store), pick);
}

const samePlace = (a: NotePlace | null, b: NotePlace | null) =>
  a === b || (!!a && !!b && a.sheetId === b.sheetId && a.row === b.row && a.col === b.col);

/** Whether the showing sheet's protection keeps its notes and comments as they are. */
export function notesLocked(state: Sheets): boolean {
  return sheetForbids(activeSheetOf(state), 'objects');
}

/** The note on the active cell. */
export function activeNote(state: Sheets): Note | undefined {
  const { row, col } = state.selection.active;
  return noteAt(activeSheetOf(state).notes, row, col);
}

/** Whether New Note can put a note on the active cell: not locked, and no thread there. */
export function canNote(state: Sheets): boolean {
  const { row, col } = state.selection.active;
  return !notesLocked(state) && !commentAt(activeSheetOf(state).comments, row, col);
}

/** Whether any selected cell has a note, for Delete Note. */
function selectionHasNotes(state: Sheets): boolean {
  const notes = activeSheetOf(state).notes ?? [];
  return notes.some((note) => rangesContain(state.selection.ranges, note.row, note.col));
}

/** Changes the note at `place` in one undoable step. */
function changeNote(
  state: Sheets,
  label: string,
  { sheetId, row, col }: NotePlace,
  change: (note: Note) => Note,
): void {
  state.transact(label, (tx) => {
    const notes = sheetOf(tx.workbook, sheetId).notes ?? [];
    tx.updateSheet(sheetId, {
      notes: notes.map((note) => (note.row === row && note.col === col ? change(note) : note)),
    });
  });
}

/**
 * New Note (Shift+F2): puts a note signed with the user's name on the
 * active cell and opens it for typing; Edit Note on a cell that has one.
 */
export function newNote(store: SheetsStore): void {
  const state = store.getState();
  if (state.edit || !canNote(state)) return;
  const { activeSheet: sheetId } = state;
  const { row, col } = state.selection.active;
  if (!activeNote(state))
    state.transact('New Note', (tx) => {
      const notes = sheetOf(tx.workbook, sheetId).notes ?? [];
      tx.updateSheet(sheetId, { notes: [...notes, { row, col, author: authorName(), text: '' }] });
    });
  notesView(store).setState({ editing: { sheetId, row, col } });
}

/** Ends typing in a note, keeping what was typed as one undoable step. */
export function finishNote(store: SheetsStore, text: string): void {
  const view = notesView(store);
  const place = view.getState().editing;
  if (!place) return;
  view.setState({ editing: null });
  const state = store.getState();
  const sheet = state.engine.workbook.sheets.find((each) => each.id === place.sheetId);
  const note = sheet && noteAt(sheet.notes, place.row, place.col);
  if (note && note.text !== text)
    changeNote(state, 'Edit Note', place, (old) => ({ ...old, text }));
}

/** Deletes the notes on the selected cells (Delete Note). */
export function deleteNotes(store: SheetsStore): void {
  const state = store.getState();
  if (state.edit || notesLocked(state) || !selectionHasNotes(state)) return;
  const { activeSheet: sheetId, selection } = state;
  notesView(store).setState({ editing: null });
  state.transact('Delete Note', (tx) => clearNotes(tx, sheetId, selection.ranges));
}

/** Show/Hide Note: keeps the active cell's note showing, or back to showing on hover. */
export function toggleNote(store: SheetsStore): void {
  const state = store.getState();
  const note = activeNote(state);
  if (!note || notesLocked(state)) return;
  const place = { sheetId: state.activeSheet, row: note.row, col: note.col };
  changeNote(state, note.visible ? 'Hide Note' : 'Show Note', place, ({ visible, ...rest }) =>
    visible ? rest : { ...rest, visible: true },
  );
}

/** Show All Notes: shows every note, or only those shown one by one. */
export function toggleAllNotes(store: SheetsStore): void {
  const view = notesView(store);
  view.setState({ showAll: !view.getState().showAll });
}

/**
 * Previous Note and Next Note: selects the cell of the note before or
 * after the active cell, across rows then down, coming round at the ends,
 * and opens it for typing.
 */
export function stepNote(store: SheetsStore, direction: 1 | -1): void {
  const state = store.getState();
  if (state.edit) return;
  const notes = notesInOrder(activeSheetOf(state).notes ?? []);
  if (!notes.length) return;
  const { row, col } = state.selection.active;
  const after = (note: Note) => note.row > row || (note.row === row && note.col > col);
  const before = (note: Note) => note.row < row || (note.row === row && note.col < col);
  const next =
    direction === 1
      ? (notes.find(after) ?? notes[0])
      : (notes.findLast(before) ?? notes[notes.length - 1]);
  if (!next) return;
  state.select(cellSelection(next.row, next.col));
  if (!notesLocked(state))
    notesView(store).setState({
      editing: { sheetId: state.activeSheet, row: next.row, col: next.col },
    });
}

/** Notes the pointer rests on: shown while it stays over the cell. */
export function noteHover(store: SheetsStore, cell: CellRef | null): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const over = cell && noteAt(sheet.notes, cell.row, cell.col);
  const hover = over ? { sheetId: sheet.id, row: over.row, col: over.col } : null;
  const view = notesView(store);
  if (!samePlace(view.getState().hover, hover)) view.setState({ hover });
}

/** Shift+F2 adds a note to the active cell or opens its note, as in Excel. */
export function notesKeyDown(
  store: SheetsStore,
  event: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean },
): boolean {
  if (event.key !== 'F2' || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)
    return false;
  const state = store.getState();
  if (state.edit || !canNote(state)) return false;
  newNote(store);
  return true;
}
