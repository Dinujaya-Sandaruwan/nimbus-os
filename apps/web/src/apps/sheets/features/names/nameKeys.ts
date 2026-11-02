import type { KeyboardEvent } from 'react';

import { pastableNames, PASTE_NAME } from '../../shared/store/formulaInsert';
import type { SheetsStore } from '../../shared/store/store';

import { CREATE_NAMES, NAME_MANAGER } from './nameDialogs';

/**
 * The Defined Names keys on the sheet: Ctrl+F3 for Name Manager,
 * Ctrl+Shift+F3 for Create from Selection, and F3 for Paste Name when
 * there are names to paste.
 */
export function nameKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  if (event.key !== 'F3' || event.altKey) return false;
  const state = store.getState();
  const mod = event.ctrlKey || event.metaKey;
  if (mod) state.openDialog(event.shiftKey ? CREATE_NAMES : NAME_MANAGER);
  else if (event.shiftKey) return false;
  else if (pastableNames(state.engine.workbook, state.activeSheet).length)
    state.openDialog(PASTE_NAME);
  return true;
}
