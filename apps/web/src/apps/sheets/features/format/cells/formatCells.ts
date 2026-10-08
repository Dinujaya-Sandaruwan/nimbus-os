import type { RangeRef } from '../../../shared/model/address';
import { mergeAt, type Sheet } from '../../../shared/model/sheet';
import { styleIdAt } from '../../../shared/model/styleAt';
import {
  getStyle,
  type BorderEdge,
  type CellStyle,
  type StyleTable,
} from '../../../shared/model/styles';
import { activeRangeOf } from '../../../shared/store/selection';
import { activeSheetOf, type Sheets, type SheetsStore } from '../../../shared/store/store';
import { mergeCells, mergeDiscards, MERGE_WARNING } from '../merge';

/**
 * Format Cells (Ctrl+1) without React: what the selection looks like when
 * the dialog opens, and the changes it makes on OK. Only what the dialog's
 * controls touched changes, so cells keep whatever else differs between them.
 */

/** The name DialogHost knows Format Cells by; its target is the tab to open on. */
export const FORMAT_CELLS = 'formatCells';

export type FormatTab = 'number' | 'alignment' | 'font' | 'border' | 'fill' | 'protection';

export const FORMAT_TABS: readonly { id: FormatTab; label: string }[] = [
  { id: 'number', label: 'Number' },
  { id: 'alignment', label: 'Alignment' },
  { id: 'font', label: 'Font' },
  { id: 'border', label: 'Border' },
  { id: 'fill', label: 'Fill' },
  { id: 'protection', label: 'Protection' },
];

// Ctrl+1 opens on the tab last used, as Excel's does.
let lastTab: FormatTab = 'number';

/** The tab Format Cells opens on when none is asked for. */
export const rememberedTab = (): FormatTab => lastTab;

/** Remembers the tab Format Cells closed on. */
export function rememberTab(tab: FormatTab): void {
  lastTab = tab;
}

/** Opens Format Cells, on `tab` or the one last used. */
export function openFormatCells(store: SheetsStore, tab?: FormatTab): void {
  store.getState().openDialog(FORMAT_CELLS, tab ?? null);
}

/** The edges the Border tab sets: the selection's outline, the lines inside it, and the diagonals. */
export type EdgeKey =
  'top' | 'bottom' | 'left' | 'right' | 'insideH' | 'insideV' | 'diagonalUp' | 'diagonalDown';

export const EDGE_KEYS: readonly EdgeKey[] = [
  'top',
  'bottom',
  'left',
  'right',
  'insideH',
  'insideV',
  'diagonalUp',
  'diagonalDown',
];

/** An edge as the Border tab shows it: a line, none, or `mixed` where the cells differ. */
export type EdgeState = BorderEdge | null | 'mixed';

/** The edges changed on the Border tab; those left out stay as each cell has them. */
export type BorderDraft = Partial<Record<EdgeKey, BorderEdge | null>>;

/** What Format Cells opens on. */
export interface FormatSelection {
  /** The active cell's style, which the controls show. */
  style: Readonly<CellStyle>;
  /** Properties the selected cells don't agree on, which show blank. */
  mixed: ReadonlySet<keyof CellStyle>;
  borders: Record<EdgeKey, EdgeState>;
  /** Whether the selection spans more than one row, and more than one column (Inside lines). */
  rows: boolean;
  cols: boolean;
  /** Merge cells: true when merged, undefined when part is. */
  merged: boolean | undefined;
  /** The active cell's value, for the Number tab's sample. */
  value: number | string | boolean | null;
}

/** How many cells are looked at to tell whether a property is mixed; whole columns would take too long. */
const SAMPLE = 4096;

function* cellsOf(ranges: readonly RangeRef[], limit = SAMPLE): Generator<[number, number]> {
  let seen = 0;
  for (const range of ranges)
    for (let row = range.top; row <= range.bottom; row++)
      for (let col = range.left; col <= range.right; col++) {
        if (seen++ >= limit) return;
        yield [row, col];
      }
}

const sameEdge = (a: BorderEdge | null, b: BorderEdge | null) =>
  JSON.stringify(a) === JSON.stringify(b);

/** One edge as every cell along it has it, or mixed. */
function edgeOf(sheet: Sheet, table: StyleTable, range: RangeRef, key: keyof CellStyle): EdgeState {
  let found: BorderEdge | null | undefined;
  for (const [row, col] of cellsOf([range], 512)) {
    const edge = getStyle(table, styleIdAt(sheet, row, col))[key] as BorderEdge | null;
    if (found === undefined) found = edge;
    else if (!sameEdge(found, edge)) return 'mixed';
  }
  return found ?? null;
}

/** The selection's look when Format Cells opens. */
export function readSelection(state: Sheets): FormatSelection {
  const sheet = activeSheetOf(state);
  const table = state.engine.workbook.styles;
  const { ranges, active } = state.selection;
  const style = getStyle(table, styleIdAt(sheet, active.row, active.col));
  const ids = new Set<number>();
  for (const [row, col] of cellsOf(ranges)) ids.add(styleIdAt(sheet, row, col));
  const mixed = new Set<keyof CellStyle>();
  for (const id of ids) {
    const other = getStyle(table, id);
    for (const key of Object.keys(style) as (keyof CellStyle)[])
      if (JSON.stringify(other[key]) !== JSON.stringify(style[key])) mixed.add(key);
  }
  const range = activeRangeOf(state.selection);
  const rows = range.bottom > range.top;
  const cols = range.right > range.left;
  const at = (part: Partial<RangeRef>, key: keyof CellStyle) =>
    edgeOf(sheet, table, { ...range, ...part }, key);
  const borders: Record<EdgeKey, EdgeState> = {
    top: at({ bottom: range.top }, 'borderTop'),
    bottom: at({ top: range.bottom }, 'borderBottom'),
    left: at({ right: range.left }, 'borderLeft'),
    right: at({ left: range.right }, 'borderRight'),
    insideH: rows ? at({ bottom: range.bottom - 1 }, 'borderBottom') : null,
    insideV: cols ? at({ right: range.right - 1 }, 'borderRight') : null,
    diagonalUp: at({}, 'borderDiagonalUp'),
    diagonalDown: at({}, 'borderDiagonalDown'),
  };
  const merges = ranges.map((each) => mergeAt(sheet, each.top, each.left));
  const whole = ranges.every((each, index) => {
    const merge = merges[index];
    return merge?.bottom === each.bottom && merge.right === each.right;
  });
  const value = sheet.cells.get(active.row)?.get(active.col)?.value ?? null;
  return {
    style,
    mixed,
    borders,
    rows,
    cols,
    merged: whole ? true : merges.some(Boolean) ? undefined : false,
    value: typeof value === 'object' && value !== null ? null : value,
  };
}

/** Each cell's own edge keys, for the Border tab's edges of one range. */
function borderPatches(range: RangeRef, draft: BorderDraft): [RangeRef, Partial<CellStyle>][] {
  const patches: [RangeRef, Partial<CellStyle>][] = [];
  const add = (part: Partial<RangeRef>, patch: Partial<CellStyle>) =>
    patches.push([{ ...range, ...part }, patch]);
  const { top, bottom, left, right, insideH, insideV, diagonalUp, diagonalDown } = draft;
  // Lines inside the range go on both cells either side, as All Borders draws them.
  if (insideH !== undefined && range.bottom > range.top) {
    add({ bottom: range.bottom - 1 }, { borderBottom: insideH });
    add({ top: range.top + 1 }, { borderTop: insideH });
  }
  if (insideV !== undefined && range.right > range.left) {
    add({ right: range.right - 1 }, { borderRight: insideV });
    add({ left: range.left + 1 }, { borderLeft: insideV });
  }
  if (top !== undefined) add({ bottom: range.top }, { borderTop: top });
  if (bottom !== undefined) add({ top: range.bottom }, { borderBottom: bottom });
  if (left !== undefined) add({ right: range.left }, { borderLeft: left });
  if (right !== undefined) add({ left: range.right }, { borderRight: right });
  if (diagonalUp !== undefined) add({}, { borderDiagonalUp: diagonalUp });
  if (diagonalDown !== undefined) add({}, { borderDiagonalDown: diagonalDown });
  return patches;
}

/** What OK in Format Cells applies. */
export interface FormatChanges {
  /** The properties the controls changed. */
  style: Partial<CellStyle>;
  borders: BorderDraft;
  /** Merge cells, when it was changed. */
  merge?: boolean;
  /** Custom number formats deleted: cells anywhere in the workbook showing them go back to General. */
  deletedFormats?: readonly string[];
}

/** The cells of every sheet whose number format is one of `codes`, as one-cell ranges by sheet. */
function cellsShowing(state: Sheets, codes: readonly string[]): [number, RangeRef[]][] {
  const table = state.engine.workbook.styles;
  return state.engine.workbook.sheets.map((sheet) => {
    const ranges: RangeRef[] = [];
    for (const [row, cols] of sheet.cells)
      for (const [col, cell] of cols)
        if (codes.includes(getStyle(table, cell.style).numFmt))
          ranges.push({ top: row, left: col, bottom: row, right: col });
    return [sheet.id, ranges];
  });
}

/** Applies Format Cells' changes to every selected cell, as one undoable step. */
export function applyFormatCells(store: SheetsStore, changes: FormatChanges): void {
  const state = store.getState();
  const { ranges } = state.selection;
  const patches = ranges.flatMap((range) => borderPatches(range, changes.borders));
  const deleted = changes.deletedFormats?.length ? cellsShowing(state, changes.deletedFormats) : [];
  if (Object.keys(changes.style).length > 0 || patches.length > 0 || deleted.length > 0)
    state.transact('Format Cells', (tx) => {
      for (const [sheetId, cells] of deleted)
        if (cells.length) tx.patchStyle(sheetId, cells, { numFmt: 'General' });
      if (Object.keys(changes.style).length > 0)
        tx.patchStyle(state.activeSheet, ranges, changes.style);
      for (const [range, patch] of patches) tx.patchStyle(state.activeSheet, [range], patch);
    });
  if (changes.merge === false) mergeCells(store, 'unmerge');
  else if (changes.merge) {
    if (mergeDiscards(activeSheetOf(store.getState()), ranges, 'cells'))
      store.getState().openDialog(MERGE_WARNING, 'cells');
    else mergeCells(store, 'cells');
  }
}

/** A style with the Border tab's edges for a single cell, as the Style dialog keeps them. */
export function withBorders(style: Readonly<CellStyle>, draft: BorderDraft): CellStyle {
  const pick = (key: EdgeKey, current: BorderEdge | null) => {
    const value = draft[key];
    return value === undefined ? current : value;
  };
  return {
    ...style,
    borderTop: pick('top', style.borderTop),
    borderBottom: pick('bottom', style.borderBottom),
    borderLeft: pick('left', style.borderLeft),
    borderRight: pick('right', style.borderRight),
    borderDiagonalUp: pick('diagonalUp', style.borderDiagonalUp),
    borderDiagonalDown: pick('diagonalDown', style.borderDiagonalDown),
  };
}

/** What each tab of Format Cells is handed. */
export interface TabProps {
  /** The style the controls show: the selection's, with the dialog's changes so far. */
  style: Readonly<CellStyle>;
  /** Whether the selected cells differ on a property the dialog hasn't changed. */
  mixed: (key: keyof CellStyle) => boolean;
  change: (patch: Partial<CellStyle>) => void;
}
