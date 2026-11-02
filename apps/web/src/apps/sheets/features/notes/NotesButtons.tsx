import { StickyNote } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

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
