import { MAX_COLS, MAX_ROWS, parseSheetA1, type RangeRef } from '../../shared/model/address';
import {
  pageSetupOf,
  type IndexSpan,
  type SheetPageSetup,
} from '../../shared/model/pageSetup';
import { insertBreaks, removeBreaks } from '../../shared/store/pageBreaks';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

/** The name DialogHost knows Page Setup by; its target is the tab to open on. */
export const PAGE_SETUP = 'pageSetup';

export type PageSetupTab = 'page' | 'margins' | 'headerFooter' | 'sheet';

/** Changes how the active sheet prints, as one undoable step. */
export function changePageSetup(
  store: SheetsStore,
  label: string,
  patch: Partial<SheetPageSetup>,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const before = pageSetupOf(sheet);
  const changed = (Object.keys(patch) as (keyof SheetPageSetup)[]).some(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(patch[key]),
  );
  if (!changed) return;
  state.transact(label, (tx) => tx.updateSheet(sheet.id, { pageSetup: { ...before, ...patch } }));
}

/** Print Area > Set Print Area: the first selected range. */
export function setPrintArea(store: SheetsStore): void {
  const [range] = store.getState().selection.ranges;
  if (!range) return;
  const { top, left, bottom, right } = range;
  changePageSetup(store, 'Set Print Area', { printArea: { top, left, bottom, right } });
}

export function clearPrintArea(store: SheetsStore): void {
  changePageSetup(store, 'Clear Print Area', { printArea: null });
}

/** The breaks the active cell means: a whole row or column selected means only that way. */
function breaksHere(store: SheetsStore): { row: number | null; col: number | null } {
  const { selection } = store.getState();
  const { row, col } = selection.active;
  const range = selection.ranges[0];
  const wholeRow = range && range.left === 0 && range.right === MAX_COLS - 1;
  const wholeCol = range && range.top === 0 && range.bottom === MAX_ROWS - 1;
  return {
    row: row > 0 && !wholeCol ? row : null,
    col: col > 0 && !wholeRow ? col : null,
  };
}

export function insertBreakHere(store: SheetsStore): void {
  const { row, col } = breaksHere(store);
  insertBreaks(store, row, col);
}

export function removeBreakHere(store: SheetsStore): void {
  const { selection } = store.getState();
  removeBreaks(store, selection.active.row, selection.active.col);
}

/** Whether the active cell has a manual break above it or to its left. */
export function hasBreakHere(store: SheetsStore): boolean {
  const state = store.getState();
  const breaks = activeSheetOf(state).pageBreaks;
  const { row, col } = state.selection.active;
  return !!breaks && (breaks.rows.includes(row) || breaks.cols.includes(col));
}

/** The range typed in Print area; null for blank, undefined when it isn't one. */
export function parsePrintArea(text: string): RangeRef | null | undefined {
  const typed = text.trim().replace(/^=/, '');
  if (!typed) return null;
  const ref = parseSheetA1(typed)?.ref;
  if (!ref) return undefined;
  const { top, left, bottom, right } = ref;
  return { top, left, bottom, right };
}

/** Rows or columns typed in Print titles; null for blank, undefined when they aren't any. */
export function parseTitles(text: string, axis: 'rows' | 'cols'): IndexSpan | null | undefined {
  const typed = text.trim().replace(/^=/, '');
  if (!typed) return null;
  const single = /^\$?(\w+)$/.exec(typed)?.[1];
  const ref = parseSheetA1(single ? `${single}:${single}` : typed)?.ref;
  if (ref?.kind !== axis) return undefined;
  return axis === 'rows'
    ? { first: ref.top, last: ref.bottom }
    : { first: ref.left, last: ref.right };
}
