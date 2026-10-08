import { StickyNote, Trash2 } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheets, useSheetsStore } from '../../shared/store/store';

import { deleteNotes, notesLocked, selectionHasNotes } from './notes';
import { notesRibbonMenu } from './notesMenu';

/** Review > Notes: a menu to add, step through, show and hide notes. */
export function NotesButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Notes"
      icon={<StickyNote size={22} />}
      size="large"
      tip="Notes: add a note to the selected cell, step through the sheet's notes, or show and hide them."
      menu={() => notesRibbonMenu(store)}
    />
  );
}

/** Review > Comments' Delete: deletes the notes on the selected cells. */
export function DeleteNoteButton() {
  const store = useSheetsStore();
  const enabled = useSheets((state) => selectionHasNotes(state) && !notesLocked(state));
  return (
    <RibbonButton
      label="Delete"
      icon={<Trash2 size={14} />}
      showLabel
      tip="Delete the notes on the selected cells."
      disabled={!enabled}
      onClick={() => deleteNotes(store)}
    />
  );
}
