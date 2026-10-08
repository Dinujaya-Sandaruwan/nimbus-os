import type { MenuEntry } from '@/shell/menu/types';

import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import {
  activeNote,
  deleteNotes,
  newNote,
  notesLocked,
  notesView,
  stepNote,
  toggleAllNotes,
  toggleNote,
} from './notes';

/** The cell right-click menu's note items: New Note, or Edit, Delete and Show/Hide Note. */
export function noteMenu(store: SheetsStore): MenuEntry[] {
  const state = store.getState();
  const locked = notesLocked(state);
  if (!activeNote(state))
    return [{ label: 'New Note', disabled: locked, onSelect: () => newNote(store) }];
  return [
    { label: 'Edit Note', disabled: locked, onSelect: () => newNote(store) },
    { label: 'Delete Note', disabled: locked, onSelect: () => deleteNotes(store) },
    { label: 'Show/Hide Note', disabled: locked, onSelect: () => toggleNote(store) },
  ];
}

/** Review > Notes' menu, in Excel's order. */
export function notesRibbonMenu(store: SheetsStore): MenuEntry[] {
  const state = store.getState();
  const locked = notesLocked(state);
  const note = activeNote(state);
  const any = (activeSheetOf(state).notes ?? []).length > 0;
  return [
    {
      label: note ? 'Edit Note' : 'New Note',
      disabled: locked,
      onSelect: () => newNote(store),
    },
    { label: 'Previous Note', disabled: !any, onSelect: () => stepNote(store, -1) },
    { label: 'Next Note', disabled: !any, onSelect: () => stepNote(store, 1) },
    { label: 'Show/Hide Note', disabled: !note || locked, onSelect: () => toggleNote(store) },
    {
      label: 'Show All Notes',
      checked: notesView(store).getState().showAll,
      onSelect: () => toggleAllNotes(store),
    },
  ];
}
