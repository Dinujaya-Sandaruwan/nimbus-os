import type { KeyboardEvent } from 'react';

import { cancelEdit, commitEdit, startEdit, updateEdit } from '../../shared/store/editing';
import {
  acceptCompletion,
  dismissCompletion,
  moveCompletion,
} from '../../shared/store/formulaHelp';
import { navigateByKey } from '../../shared/store/navigate';
import { pointByKey, toggleAbsolute } from '../../shared/store/pointing';
import type { SheetsStore } from '../../shared/store/store';

/**
 * The keys that start, steer and end an edit: on the grid, typing a
 * character, F2, Backspace and Delete; in the editor, Enter, Tab, Escape,
 * Alt+Enter, Ctrl+Enter, F2 and, in Enter mode, the arrows.
 */

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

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

/** Something to do when a formula can't be put in its cell, as showing why. */
export type OnProblem = (store: SheetsStore) => void;

/** The dialog saying what's wrong with a formula, as features/editing/FormulaProblem shows it. */
export const FORMULA_PROBLEM = 'formulaProblem';

const showProblem: OnProblem = (store) => {
  store.getState().openDialog(FORMULA_PROBLEM);
};

/**
 * Puts the edit in its cell and, when it went in, moves on as the key
 * that ended it says (Enter down, Tab across, an arrow its way).
 */
export function finishEdit(
  store: SheetsStore,
  move: Parameters<typeof navigateByKey>[1] | null,
  options: { fill?: boolean; onProblem?: OnProblem } = {},
): boolean {
  const result = commitEdit(store, { fill: options.fill });
  if (!result.ok) {
    (options.onProblem ?? showProblem)(store);
    return false;
  }
  if (move) navigateByKey(store, move);
  return true;
}

/** The text with `insert` in place of what's selected, and the caret after it. */
function typeInto(text: string, start: number, end: number, insert: string) {
  const next = text.slice(0, start) + insert + text.slice(end);
  return { text: next, selStart: start + insert.length, selEnd: start + insert.length };
}

const noMods = { ctrlKey: false, metaKey: false, altKey: false };

/** Keys in the editor; returns whether one was used. */
export function editorKeyDown(
  store: SheetsStore,
  event: KeyboardEvent<HTMLTextAreaElement>,
  onProblem?: OnProblem,
): boolean {
  const { edit } = store.getState();
  if (!edit) return false;
  const mod = event.ctrlKey || event.metaKey;
  // AutoComplete's list, while it shows, takes the keys that move in and pick from it.
  if (!mod && !event.altKey) {
    if (event.key === 'ArrowDown' && moveCompletion(store, 1)) return true;
    if (event.key === 'ArrowUp' && moveCompletion(store, -1)) return true;
    if (event.key === 'Tab' && !event.shiftKey && acceptCompletion(store)) return true;
    if (event.key === 'Escape' && dismissCompletion(store)) return true;
  }
  switch (event.key) {
    case 'Escape':
      cancelEdit(store);
      return true;
    case 'Enter': {
      if (event.altKey) {
        const box = event.currentTarget;
        updateEdit(store, typeInto(edit.text, box.selectionStart, box.selectionEnd, '\n'));
        return true;
      }
      if (mod) {
        finishEdit(store, null, { fill: true, onProblem });
        return true;
      }
      finishEdit(store, { key: 'Enter', shiftKey: event.shiftKey, ...noMods }, { onProblem });
      return true;
    }
    case 'Tab':
      if (mod || event.altKey) return false;
      finishEdit(store, { key: 'Tab', shiftKey: event.shiftKey, ...noMods }, { onProblem });
      return true;
    case 'F2':
      updateEdit(store, { mode: edit.mode === 'edit' ? 'enter' : 'edit' });
      return true;
    case 'F4':
      return !mod && toggleAbsolute(store);
    default:
      if (
        edit.where === 'cell' &&
        pointByKey(store, {
          key: event.key,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
        })
      )
        return true;
      if (
        ARROWS.has(event.key) &&
        edit.mode === 'enter' &&
        !event.altKey &&
        edit.where === 'cell'
      ) {
        finishEdit(
          store,
          {
            key: event.key,
            shiftKey: event.shiftKey,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            altKey: false,
          },
          { onProblem },
        );
        return true;
      }
      return false;
  }
}
