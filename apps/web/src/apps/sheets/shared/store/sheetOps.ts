import { putCell } from '../model/cells';
import { structureLocked } from '../model/protection';
import { isValidSheetName, type Sheet } from '../model/sheet';
import type { Color } from '../model/styles';
import { sheetById, sheetByName, type Workbook } from '../model/workbook';

import { activeSheetOf, type SheetsStore } from './store';

/**
 * What the sheet tabs and the Home tab's Insert, Delete and Format do to
 * whole sheets: add, delete, rename, move, copy, colour, hide and unhide.
 * Each is one undoable step. While Protect Workbook locks the structure
 * each does nothing, as Excel greys them all out.
 */

/** Whether Protect Workbook keeps the sheets as they are. */
export const sheetsFixed = (store: SheetsStore): boolean =>
  structureLocked(store.getState().engine.workbook);

/** The sheets with tabs showing, in order. */
export const visibleSheets = (workbook: Workbook): Sheet[] =>
  workbook.sheets.filter((sheet) => sheet.visibility === 'visible');

/** Shows the next or previous visible sheet, as Ctrl+Page Down and Up do. */
export function showNextSheet(store: SheetsStore, by: 1 | -1): boolean {
  const state = store.getState();
  const sheets = visibleSheets(state.engine.workbook);
  const at = sheets.findIndex((sheet) => sheet.id === state.activeSheet);
  const next = sheets[at + by];
  if (!next) return false;
  state.setActiveSheet(next.id);
  return true;
}

/** Adds an empty sheet at `index` (after the one showing by default) and shows it. */
export function insertSheet(store: SheetsStore, index?: number): number | undefined {
  if (sheetsFixed(store)) return undefined;
  const state = store.getState();
  const { sheets } = state.engine.workbook;
  const at = index ?? sheets.findIndex((sheet) => sheet.id === state.activeSheet) + 1;
  // Showing the sheet inside the step makes Undo and Redo come back to the right one.
  return state.transact('Insert Sheet', (tx) => {
    const { sheetId } = tx.structure((engine) => engine.addSheet(undefined, at));
    store.getState().setActiveSheet(sheetId);
    return sheetId;
  });
}

/** The sheet showing after `ids` go: the next visible one, else the one before. */
function survivor(workbook: Workbook, active: number, ids: ReadonlySet<number>): number | null {
  const sheets = visibleSheets(workbook);
  if (!ids.has(active)) return active;
  const at = sheets.findIndex((sheet) => sheet.id === active);
  const after = sheets.slice(at + 1).find((sheet) => !ids.has(sheet.id));
  const before = sheets
    .slice(0, Math.max(0, at))
    .reverse()
    .find((sheet) => !ids.has(sheet.id));
  return (after ?? before)?.id ?? null;
}

/** Deletes a sheet. Returns false when it's the last one showing, which a workbook keeps. */
export function deleteSheet(store: SheetsStore, sheetId: number): boolean {
  if (sheetsFixed(store)) return false;
  const state = store.getState();
  const next = survivor(state.engine.workbook, state.activeSheet, new Set([sheetId]));
  if (next === null) return false;
  state.set({ edit: null });
  state.transact('Delete Sheet', (tx) => {
    store.getState().setActiveSheet(next);
    tx.structure((engine) => engine.deleteSheet(sheetId));
  });
  return true;
}

/** Why Excel refuses a sheet name, in its words, or null when it takes it. */
export function sheetNameProblem(workbook: Workbook, sheetId: number, name: string): string | null {
  if (!name.trim()) return 'You typed an invalid name for a sheet or chart. Make sure that:';
  const taken = sheetByName(workbook, name);
  if (taken && taken.id !== sheetId) return 'That name is already taken. Try a different one.';
  if (!isValidSheetName(name))
    return name.toLowerCase() === 'history'
      ? '"History" is a reserved name. Choose a different name.'
      : 'You typed an invalid name for a sheet or chart. Make sure that:';
  return null;
}

/** The rules Excel lists under an invalid sheet name. */
export const SHEET_NAME_RULES = [
  'The name that you type does not exceed 31 characters.',
  'The name does not contain any of the following characters: : \\ / ? * [ or ]',
  'You did not leave the name blank.',
] as const;

/** Renames a sheet and every reference to it. Returns why not when Excel wouldn't. */
export function renameSheet(store: SheetsStore, sheetId: number, name: string): string | null {
  if (sheetsFixed(store)) return null;
  const state = store.getState();
  const sheet = sheetById(state.engine.workbook, sheetId);
  if (!sheet || sheet.name === name) return null;
  const problem = sheetNameProblem(state.engine.workbook, sheetId, name);
  if (problem) return problem;
  state.transact('Rename Sheet', (tx) =>
    tx.structure((engine) => engine.renameSheet(sheetId, name)),
  );
  return null;
}

/**
 * Moves a sheet so it sits before the sheet now at `index` in the
 * workbook's order (the end for the length), as dropping its tab there does.
 */
export function moveSheet(store: SheetsStore, sheetId: number, index: number): void {
  if (sheetsFixed(store)) return;
  const state = store.getState();
  const { sheets } = state.engine.workbook;
  const from = sheets.findIndex((sheet) => sheet.id === sheetId);
  if (from < 0) return;
  const to = index > from ? index - 1 : index;
  if (to === from) return;
  state.transact('Move Sheet', (tx) => tx.structure((engine) => engine.moveSheet(sheetId, to)));
}

/** The name a copy of `name` gets: `Sheet1 (2)`, or the next number free. */
export function copyName(workbook: Workbook, name: string): string {
  const base = name.replace(/ \(\d+\)$/, '');
  for (let n = 2; ; n++) {
    const suffix = ` (${String(n)})`;
    const candidate = base.slice(0, 31 - suffix.length) + suffix;
    if (!sheetByName(workbook, candidate)) return candidate;
  }
}

/**
 * Copies a sheet, with its cells, formats, sizes and tab colour, to sit
 * before the sheet at `index`, and shows the copy.
 */
export function copySheet(store: SheetsStore, sheetId: number, index: number): number | null {
  if (sheetsFixed(store)) return null;
  const state = store.getState();
  const source = sheetById(state.engine.workbook, sheetId);
  if (!source) return null;
  const copied = state.transact('Copy Sheet', (tx) =>
    tx.structure((engine) => {
      const { sheetId: id } = engine.addSheet(copyName(engine.workbook, source.name), index);
      const copy = sheetById(engine.workbook, id);
      if (!copy) return id;
      Object.assign(copy, {
        colWidths: new Map(source.colWidths),
        rowHeights: new Map(source.rowHeights),
        defaultColWidth: source.defaultColWidth,
        defaultRowHeight: source.defaultRowHeight,
        hiddenRows: new Set(source.hiddenRows),
        hiddenCols: new Set(source.hiddenCols),
        colStyles: new Map(source.colStyles),
        rowStyles: new Map(source.rowStyles),
        merges: source.merges.map((merge) => ({ ...merge })),
        tabColor: source.tabColor,
        freeze: source.freeze && { ...source.freeze },
        zoom: source.zoom,
        showGridlines: source.showGridlines,
        pageSetup: source.pageSetup,
        pageBreaks: source.pageBreaks,
      } satisfies Partial<Sheet>);
      for (const [row, cols] of source.cells)
        for (const [col, cell] of cols) {
          if (cell.spillFrom) continue;
          // Formulas go in through the engine, so they calculate on the copy.
          if (cell.formula !== undefined) engine.setCell(id, row, col, { formula: cell.formula });
          else putCell(copy, row, col, { value: cell.value });
          const placed = copy.cells.get(row)?.get(col);
          if (placed && cell.style !== undefined) placed.style = cell.style;
          else if (!placed && cell.style !== undefined)
            putCell(copy, row, col, { value: null, style: cell.style });
        }
      store.getState().setActiveSheet(id);
      return id;
    }),
  );
  return copied ?? null;
}

/** Gives a sheet's tab a colour, or takes it away with null. */
export function setTabColor(store: SheetsStore, sheetId: number, color: Color | null): void {
  if (sheetsFixed(store)) return;
  store.getState().transact('Tab Color', (tx) => tx.updateSheet(sheetId, { tabColor: color }));
}

/** Hides a sheet's tab. Returns false for the last one showing, which Excel keeps. */
export function hideSheet(store: SheetsStore, sheetId: number): boolean {
  if (sheetsFixed(store)) return false;
  const state = store.getState();
  const next = survivor(state.engine.workbook, state.activeSheet, new Set([sheetId]));
  if (next === null) return false;
  state.set({ edit: null });
  state.transact('Hide Sheet', (tx) => {
    store.getState().setActiveSheet(next);
    tx.updateSheet(sheetId, { visibility: 'hidden' });
  });
  return true;
}

/** Shows a hidden sheet's tab again, and the sheet. */
export function unhideSheet(store: SheetsStore, sheetId: number): void {
  if (sheetsFixed(store)) return;
  const state = store.getState();
  state.transact('Unhide Sheet', (tx) => {
    tx.updateSheet(sheetId, { visibility: 'visible' });
    store.getState().setActiveSheet(sheetId);
  });
}

/** The sheets Unhide lists: hidden ones, not those a macro made very hidden. */
export const hiddenSheets = (workbook: Workbook): Sheet[] =>
  workbook.sheets.filter((sheet) => sheet.visibility === 'hidden');

/** Whether the sheet showing can be deleted or hidden: not when it's the only tab. */
export const canRemoveSheet = (store: SheetsStore): boolean =>
  visibleSheets(store.getState().engine.workbook).length > 1 &&
  activeSheetOf(store.getState()).visibility === 'visible';
