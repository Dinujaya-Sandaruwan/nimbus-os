import { rangeContains, type RangeRef } from '../../shared/model/address';
import { sheetById } from '../../shared/model/workbook';
import { cellSelection, isSingleCell } from '../../shared/store/selection';
import { activeSheetOf, type SheetsState, type SheetsStore } from '../../shared/store/store';

import {
  DEFAULT_FIND,
  findAll,
  nextMatch,
  replacedText,
  searchedText,
  type FindOptions,
  type Found,
} from './search';

/** Find and Replace, opened on its Find or Replace tab by the dialog's target. */
export const FIND_DIALOG = 'findReplace';
/** Go To (F5, Ctrl+G). */
export const GO_TO_DIALOG = 'goTo';
/** Go To Special. */
export const GO_TO_SPECIAL = 'goToSpecial';

export type FindTab = 'find' | 'replace';

/** Excel's words for what Find and Replace did. */
export const FIND_MESSAGES = {
  notFound: "We couldn't find what you were looking for. Select Options for more ways to search.",
  nothingToReplace: "We couldn't find anything to replace. Select Options for more ways to search.",
  replaced: (count: number) =>
    `All done. We made ${String(count)} replacement${count === 1 ? '' : 's'}.`,
};

/**
 * What was last looked for in each workbook, so the dialog opens with it
 * and Shift+F4 repeats it after the dialog has closed.
 */
const memory = new WeakMap<SheetsStore, { options: FindOptions; replace: string }>();

export function findMemory(store: SheetsStore): { options: FindOptions; replace: string } {
  let remembered = memory.get(store);
  if (!remembered) {
    remembered = { options: { ...DEFAULT_FIND }, replace: '' };
    memory.set(store, remembered);
  }
  return remembered;
}

/** Keeps a search for the dialog to open with and for Shift+F4. */
export function rememberFind(store: SheetsStore, options: FindOptions, replace: string): void {
  memory.set(store, { options, replace });
}

/** The ranges searched: the selection when it's more than one cell, else the whole sheet. */
export function searchArea(
  state: Pick<SheetsState, 'selection' | 'engine' | 'activeSheet'>,
): RangeRef[] | undefined {
  const sheet = sheetById(state.engine.workbook, state.activeSheet);
  return isSingleCell(state.selection, sheet?.merges) ? undefined : state.selection.ranges;
}

/**
 * Shows a found cell: makes it the active cell inside a selection being
 * searched, or selects it alone, switching sheets when it's on another.
 */
export function showFound(store: SheetsStore, found: Found, area?: readonly RangeRef[]): void {
  const state = store.getState();
  if (found.sheetId !== state.activeSheet) state.setActiveSheet(found.sheetId);
  const at = { row: found.row, col: found.col };
  const index = area?.findIndex((range) => rangeContains(range, found.row, found.col)) ?? -1;
  if (area && index >= 0)
    store.getState().select({
      ranges: area.map((range) => ({ ...range })),
      active: at,
      activeRange: index,
      anchor: { row: area[index]?.top ?? at.row, col: area[index]?.left ?? at.col },
    });
  else store.getState().select(cellSelection(found.row, found.col));
}

/** Every match, in Find Next's order, from where the search would look. */
export function findEvery(store: SheetsStore, options: FindOptions): Found[] {
  const state = store.getState();
  return findAll(state.engine.workbook, state.activeSheet, options, searchArea(state));
}

/** Find Next (or Find Previous, Shift with Find Next): goes to the next match. */
export function findStep(
  store: SheetsStore,
  options: FindOptions,
  back = false,
): Found | undefined {
  const state = store.getState();
  const area = searchArea(state);
  const found = findAll(state.engine.workbook, state.activeSheet, options, area);
  const next = nextMatch(
    found,
    { sheetId: state.activeSheet, ...state.selection.active },
    options.by,
    back,
  );
  if (next) showFound(store, next, area);
  return next;
}

/** Replace always works on what was typed, whatever Look in says. */
const forReplace = (options: FindOptions): FindOptions => ({ ...options, lookIn: 'formulas' });

/**
 * Replace: replaces the active cell's match and goes on to the next, or
 * when the active cell doesn't match, just finds the next one first.
 */
export function replaceStep(
  store: SheetsStore,
  options: FindOptions,
  by: string,
): 'replaced' | 'found' | 'none' {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  const text = searchedText(state.engine.workbook, sheet, row, col, 'formulas');
  const replaced = text === undefined ? undefined : replacedText(text, forReplace(options), by);
  if (replaced === undefined) return findStep(store, forReplace(options)) ? 'found' : 'none';
  state.transact('Replace', (tx) => tx.enter(sheet.id, row, col, replaced));
  findStep(store, forReplace(options));
  return 'replaced';
}

/** Replace All, as one step to undo; returns how many cells it changed. */
export function replaceEvery(store: SheetsStore, options: FindOptions, by: string): number {
  const state = store.getState();
  const { workbook } = state.engine;
  const changes: { found: Found; text: string }[] = [];
  for (const found of findEvery(store, forReplace(options))) {
    const sheet = sheetById(workbook, found.sheetId);
    const text = sheet && searchedText(workbook, sheet, found.row, found.col, 'formulas');
    const replaced = text === undefined ? undefined : replacedText(text, forReplace(options), by);
    if (replaced !== undefined) changes.push({ found, text: replaced });
  }
  if (changes.length)
    state.transact('Replace All', (tx) => {
      for (const { found, text } of changes) tx.enter(found.sheetId, found.row, found.col, text);
    });
  return changes.length;
}

/**
 * Ctrl+F and Ctrl+H open Find and Replace on Find or Replace; Ctrl+G and
 * F5 open Go To; Shift+F4 finds the next match of the last search.
 */
export function findKeyDown(
  store: SheetsStore,
  event: {
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    code: string;
    key: string;
  },
): boolean {
  const state = store.getState();
  if (state.edit || event.altKey) return false;
  const ctrl = event.ctrlKey || event.metaKey;
  if (ctrl && !event.shiftKey && event.code === 'KeyF') state.openDialog(FIND_DIALOG, 'find');
  else if (ctrl && !event.shiftKey && event.code === 'KeyH')
    state.openDialog(FIND_DIALOG, 'replace');
  else if (
    (ctrl && !event.shiftKey && event.code === 'KeyG') ||
    (!ctrl && !event.shiftKey && event.key === 'F5')
  )
    state.openDialog(GO_TO_DIALOG);
  else if (!ctrl && event.shiftKey && event.key === 'F4') {
    const { options } = findMemory(store);
    if (options.what) findStep(store, options);
    else state.openDialog(FIND_DIALOG, 'find');
  } else return false;
  return true;
}
