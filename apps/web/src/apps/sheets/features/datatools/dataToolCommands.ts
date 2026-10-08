import { patchStyle } from '../../shared/model/styles';
import { styleIdAt } from '../../shared/model/styleAt';
import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { sheetOf, type Tx } from '../../shared/store/tx';

import type { CellWrite } from './cells';
import { flashFill } from './flashFill';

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
