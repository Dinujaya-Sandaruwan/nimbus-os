import { cellRange, parseSheetA1, type RangeRef } from '../../shared/model/address';
import { patchStyle } from '../../shared/model/styles';
import { styleIdAt } from '../../shared/model/styleAt';
import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { sheetOf, type Tx } from '../../shared/store/tx';

import { anyContent, type CellWrite } from './cells';
import { flashFill } from './flashFill';
import { EMPTY_RANGE_MESSAGE, toolRange } from './region';
import { removeDuplicates, type RemoveDuplicatesOptions } from './removeDuplicates';
import { ONE_COLUMN_MESSAGE, textToColumns, type TextToColumnsOptions } from './textToColumns';

/** Applies a data tool's writes: each cell's contents, then its style or number format. */
export function applyWrites(tx: Tx, sheetId: number, writes: readonly CellWrite[]): void {
  for (const { row, col, input, style, format } of writes) {
    tx.setCell(sheetId, row, col, input);
    if (style !== undefined) tx.setStyleId(sheetId, row, col, style);
    if (format !== undefined) {
      const sheet = sheetOf(tx.workbook, sheetId);
      const id = patchStyle(tx.workbook.styles, styleIdAt(sheet, row, col), { numFmt: format });
      tx.setStyleId(sheetId, row, col, id);
    }
  }
}

/**
 * Flash Fill: fills the active cell's column from the pattern of the
 * examples typed in it, or says why it can't.
 */
export function runFlashFill(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const result = flashFill(state.engine.workbook, sheet, state.selection.active);
  if (!result.ok) {
    showAlert(store, result.message);
    return;
  }
  state.transact('Flash Fill', (tx) => applyWrites(tx, sheet.id, result.writes));
}

/** Ctrl+E (Cmd+E on a Mac) runs Flash Fill, as in Excel. */
export function flashFillKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return false;
  if (event.code !== 'KeyE' || store.getState().edit) return false;
  runFlashFill(store);
  return true;
}

/** The dialog names of Remove Duplicates; each target is JSON naming the range. */
export const REMOVE_DUPLICATES = 'removeDuplicates';
export const DUPLICATES_EXPAND = 'removeDuplicatesExpand';

/** What the Expand the selection warning chooses between. */
export interface ExpandTarget {
  range: RangeRef;
  expandable: RangeRef;
}

/** The range a data tool's dialog target names, or undefined when it names none. */
export function rangeOf(target: string | null): RangeRef | undefined {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    if (typeof value !== 'object' || value === null) return undefined;
    const { top, left, bottom, right } = value as Partial<RangeRef>;
    return [top, left, bottom, right].every((each) => typeof each === 'number')
      ? (value as RangeRef)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Data > Remove Duplicates: works on the current region of a single cell
 * or the selected range, asking first whether to take in the filled cells
 * touching a selected range.
 */
export function openRemoveDuplicates(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { ranges, activeRange, active } = state.selection;
  const selected = ranges[activeRange] ?? cellRange(active.row, active.col);
  const { range, expandable } = toolRange(sheet, selected);
  if (!anyContent(sheet, expandable ?? range)) {
    showAlert(store, EMPTY_RANGE_MESSAGE);
    return;
  }
  if (expandable)
    state.openDialog(
      DUPLICATES_EXPAND,
      JSON.stringify({ range, expandable } satisfies ExpandTarget),
    );
  else state.openDialog(REMOVE_DUPLICATES, JSON.stringify(range));
}

/**
 * Removes the rows of `range` that repeat an earlier one in the chosen
 * columns, in one undoable step, then says how many went.
 */
export function runRemoveDuplicates(
  store: SheetsStore,
  range: RangeRef,
  options: RemoveDuplicatesOptions,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const result = removeDuplicates(state.engine.workbook, sheet, range, options);
  if (result.duplicates > 0)
    state.transact('Remove Duplicates', (tx) => {
      applyWrites(tx, sheet.id, result.writes);
      tx.clearContents(sheet.id, result.clears);
      for (const clear of result.clears)
        for (let row = clear.top; row <= clear.bottom; row++)
          for (let col = clear.left; col <= clear.right; col++)
            tx.setStyleId(
              sheet.id,
              row,
              col,
              sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? 0,
            );
    });
  showAlert(store, result.message);
}

/** The ranges an Expand the selection target names, or null when it names none. */
export function expandTargetOf(target: string | null): ExpandTarget | null {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    if (typeof value !== 'object' || value === null) return null;
    const { range, expandable } = value as Record<string, unknown>;
    const parsed = rangeOf(JSON.stringify(range ?? null));
    const wider = rangeOf(JSON.stringify(expandable ?? null));
    return parsed && wider ? { range: parsed, expandable: wider } : null;
  } catch {
    return null;
  }
}

/** The dialog names of Text to Columns: the wizard (target: the source) and its replace prompt. */
export const TEXT_TO_COLUMNS = 'textToColumns';
export const TEXT_REPLACE = 'textToColumnsReplace';

/** What the replace prompt runs once the user says yes. */
export interface TextReplaceTarget {
  source: RangeRef;
  options: TextToColumnsOptions;
}

/** A range typed in a data tool's box, with or without `=`, `$`s or a sheet. */
export function readRange(text: string): RangeRef | undefined {
  const parsed = parseSheetA1(text.trim().replace(/^=/, '').trim());
  if (!parsed) return undefined;
  const { top, left, bottom, right } = parsed.ref;
  return { top, left, bottom, right };
}

/**
 * Data > Text to Columns: works on the selected column, or on the active
 * cell's column of its current region; more than one column is refused.
 */
export function openTextToColumns(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { ranges, activeRange, active } = state.selection;
  const selected = ranges[activeRange] ?? cellRange(active.row, active.col);
  if (ranges.length > 1 || selected.right > selected.left) {
    showAlert(store, ONE_COLUMN_MESSAGE);
    return;
  }
  const { range } = toolRange(sheet, selected);
  const source = { ...range, left: active.col, right: active.col };
  if (!anyContent(sheet, source)) {
    showAlert(store, EMPTY_RANGE_MESSAGE);
    return;
  }
  state.openDialog(TEXT_TO_COLUMNS, JSON.stringify(source));
}

/**
 * Finishes Text to Columns: asks first when it would write over cells
 * that hold something, unless `replace` says that was answered.
 */
export function finishTextToColumns(
  store: SheetsStore,
  source: RangeRef,
  options: TextToColumnsOptions,
  replace = false,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const result = textToColumns(state.engine.workbook, sheet, source, options);
  if (result.replaces && !replace) {
    state.openDialog(TEXT_REPLACE, JSON.stringify({ source, options } satisfies TextReplaceTarget));
    return;
  }
  state.transact('Text to Columns', (tx) => applyWrites(tx, sheet.id, result.writes));
}

/** The source and settings a replace prompt's target holds, or null. */
export function textReplaceOf(target: string | null): TextReplaceTarget | null {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    if (typeof value !== 'object' || value === null) return null;
    const { source, options } = value as Record<string, unknown>;
    const range = rangeOf(JSON.stringify(source ?? null));
    return range && typeof options === 'object' && options !== null
      ? { source: range, options: options as TextToColumnsOptions }
      : null;
  } catch {
    return null;
  }
}
