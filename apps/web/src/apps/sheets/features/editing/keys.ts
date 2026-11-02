import type { KeyboardEvent } from 'react';

import { startEdit } from '../../shared/store/editing';
import type { SheetsStore } from '../../shared/store/store';

/**
 * The keys that start an edit from the grid: typing a character, F2,
 * Backspace; and Delete, which clears. The keys of the editor itself are
 * in shared/store/editKeys.ts, which the formula bar shares.
 */

/** Whether a key types a character, rather than being a shortcut. */
export function typesCharacter(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
) {
  return Array.from(event.key).length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** Clears the selection's contents, keeping their formatting, as Delete does. */
export function clearSelection(store: SheetsStore): void {
  const state = store.getState();
  state.transact('Clear', (tx) => tx.clearContents(state.activeSheet, state.selection.ranges));
}

/** Keys on the grid in Ready mode; returns whether one started or changed something. */
export function gridKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  if (store.getState().edit) return false;
  if (typesCharacter(event)) {
    startEdit(store, { text: event.key, mode: 'enter' });
    return true;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  switch (event.key) {
    case 'F2':
      if (event.shiftKey) return false;
      startEdit(store, { mode: 'edit' });
      return true;
    case 'Backspace':
      if (event.shiftKey) return false;
      startEdit(store, { text: '', mode: 'enter' });
      return true;
    case 'Delete':
      clearSelection(store);
      return true;
    default:
      return false;
  }
}
