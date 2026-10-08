import type { MenuEntry } from '@/shell/menu/types';

import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { activeComment, canComment, deletePost, newComment } from './comments';
import {
  activeNote,
  canNote,
  deleteNotes,
  newNote,
  notesLocked,
  notesView,
  stepNote,
  toggleAllNotes,
  toggleNote,
} from './notes';

/**
 * The cell right-click menu's comment and note items: New Comment and New
 * Note; Reply to and Delete Comment on a thread; Edit, Delete and
 * Show/Hide Note on a note.
 */
export function noteMenu(store: SheetsStore): MenuEntry[] {
  const state = store.getState();
  const locked = notesLocked(state);
  const thread = activeComment(state);
  if (thread) {
    const place = { sheetId: state.activeSheet, row: thread.row, col: thread.col };
    const first = thread.posts[0]?.id ?? '';
    return [
      { label: 'Reply to Comment', disabled: locked, onSelect: () => newComment(store) },
      {
        label: 'Delete Comment',
        disabled: locked,
        onSelect: () => deletePost(store, place, first),
      },
    ];
  }
  if (!activeNote(state))
    return [
      { label: 'New Comment', disabled: !canComment(state), onSelect: () => newComment(store) },
      { label: 'New Note', disabled: locked, onSelect: () => newNote(store) },
    ];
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
      disabled: !canNote(state),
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
