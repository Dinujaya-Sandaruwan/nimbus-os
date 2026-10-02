import { functionNames } from '../engine/functions/registry';
import { tokenize } from '../engine/lexer';

import type { EditState } from './edit';
import { updateEdit } from './editing';
import type { SheetsStore } from './store';

/**
 * Formula AutoComplete and the argument tip: the functions a name being
 * typed could be, and which argument of which function the caret is in.
 */

/** A function name being typed, from where it starts to the caret. */
export interface Completion {
  start: number;
  end: number;
  names: string[];
}

/** What a function name may follow, as with references. */
const NAME_AT_CARET = /(^=|[=(,;+\-*/^&<>:{\s])([A-Za-z_][\w.]*)$/;

/** The functions the name before the caret could be, or null when it isn't one being typed. */
export function completionAt(text: string, caret: number): Completion | null {
  if (!text.startsWith('=')) return null;
  const before = text.slice(0, caret);
  if ((before.match(/"/g)?.length ?? 0) % 2 === 1) return null;
  if (/^[\w.(]/.test(text.slice(caret))) return null;
  const match = NAME_AT_CARET.exec(before);
  const typed = match?.[2];
  if (!typed) return null;
  const prefix = typed.toUpperCase();
  const names = functionNames().filter((name) => name.startsWith(prefix));
  return names.length ? { start: caret - typed.length, end: caret, names } : null;
}

/** The list AutoComplete shows for an edit, or null when it's hidden. */
export function shownCompletion(edit: EditState): (Completion & { pick: number }) | null {
  if (edit.pick === null || edit.selStart !== edit.selEnd) return null;
  const completion = completionAt(edit.text, edit.selStart);
  if (!completion) return null;
  const pick = Math.min(edit.pick ?? 0, completion.names.length - 1);
  return { ...completion, pick };
}

/** Moves the pick up or down the list. Returns false when there's no list. */
export function moveCompletion(store: SheetsStore, by: number): boolean {
  const edit = store.getState().edit;
  const shown = edit && shownCompletion(edit);
  if (!shown) return false;
  const pick = Math.max(0, Math.min(shown.names.length - 1, shown.pick + by));
  updateEdit(store, { pick });
  return true;
}

/** Puts the function picked (or `name`) in the formula with its parenthesis, as Tab does. */
export function acceptCompletion(store: SheetsStore, name?: string): boolean {
  const edit = store.getState().edit;
  const shown = edit && shownCompletion(edit);
  if (!edit || !shown) return false;
  const chosen = name ?? shown.names[shown.pick];
  if (!chosen) return false;
  const opens = edit.text.charAt(shown.end) === '(';
  const insert = opens ? chosen : `${chosen}(`;
  const caret = shown.start + insert.length + (opens ? 1 : 0);
  updateEdit(store, {
    text: edit.text.slice(0, shown.start) + insert + edit.text.slice(shown.end),
    selStart: caret,
    selEnd: caret,
  });
  return true;
}

/** Puts AutoComplete's list away until the next key types. */
export function dismissCompletion(store: SheetsStore): boolean {
  const edit = store.getState().edit;
  if (!edit || !shownCompletion(edit)) return false;
  updateEdit(store, { pick: null });
  return true;
}

/** The function call the caret is in and which of its arguments, counting from 0. */
export function argumentAt(text: string, caret: number): { name: string; index: number } | null {
  if (!text.startsWith('=')) return null;
  const open: { name: string | null; index: number }[] = [];
  for (const token of tokenize(text)) {
    if (token.end > caret) break;
    if (token.kind === 'func') open.push({ name: token.name, index: 0 });
    else if (token.kind === '(' || token.kind === '{') open.push({ name: null, index: 0 });
    else if (token.kind === ')' || token.kind === '}') open.pop();
    else if (token.kind === ',') {
      const top = open[open.length - 1];
      if (top) top.index++;
    }
  }
  for (let i = open.length - 1; i >= 0; i--) {
    const call = open[i];
    if (call?.name) return { name: call.name, index: call.index };
  }
  return null;
}
