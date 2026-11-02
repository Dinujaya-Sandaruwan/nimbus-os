import type { KeyboardEvent } from 'react';

import { cancelEdit, checkEdit, commitEdit, updateEdit } from './editing';
import { acceptCompletion, dismissCompletion, moveCompletion } from './formulaHelp';
import { openInsertFunction, pastableNames, PASTE_NAME } from './formulaInsert';
import { navigateByKey, type NavKeys } from './navigate';
import { pointByKey, toggleAbsolute } from './pointing';
import type { SheetsStore } from './store';

/**
 * The keys of a box an edit is typed in, the cell's or the formula bar's:
 * Enter, Tab, Escape, Alt+Enter, Ctrl+Enter, F2, F3 (Paste Name),
 * Shift+F3 (Insert Function), F4, AutoComplete's keys and, in the cell,
 * the arrows that point or move on.
 */

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Something to do when a formula can't be put in its cell, as showing why. */
export type OnProblem = (store: SheetsStore) => void;

/** The dialog saying what's wrong with a formula, opened by name through DialogHost. */
export const FORMULA_PROBLEM = 'formulaProblem';

const showProblem: OnProblem = (store) => {
  store.getState().openDialog(FORMULA_PROBLEM);
};

/**
 * Puts the edit in its cell and, when it went in, moves on as the key
 * that ended it says (Enter down, Tab across, an arrow its way). The
 * store's `checkEntry` looks at it first, unless `unchecked`.
 */
export function finishEdit(
  store: SheetsStore,
  move: NavKeys | null,
  options: { fill?: boolean; onProblem?: OnProblem; unchecked?: boolean } = {},
): boolean {
  const { edit, checkEntry } = store.getState();
  if (edit && checkEntry && !options.unchecked) {
    const checked = checkEdit(edit.text);
    const { sheetId, row, col } = edit;
    const text = checked.formula ?? edit.text;
    if (checked.ok && !checkEntry({ sheetId, row, col, text, move, fill: !!options.fill }))
      return false;
  }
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
    case 'F3': {
      if (mod || event.altKey) return false;
      if (event.shiftKey) {
        openInsertFunction(store);
        return true;
      }
      // Paste Name, when there are names to paste.
      const state = store.getState();
      if (!pastableNames(state.engine.workbook, edit.sheetId).length) return false;
      state.openDialog(PASTE_NAME);
      return true;
    }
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
