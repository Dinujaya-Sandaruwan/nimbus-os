import type { MenuEntry } from '@/shell/menu/types';

import { showAlert } from '../../shared/store/alert';
import { deleteSheet, insertSheet, sheetsFixed, visibleSheets } from '../../shared/store/sheetOps';
import type { LineAxis } from '../../shared/store/sizing';
import type { SheetsStore } from '../../shared/store/store';

import { DELETE_CELLS, deleteLines, INSERT_CELLS, insertLines, insertOrAsk } from './cells';

export const LAST_SHEET = 'A workbook must contain at least one visible worksheet.';

/** Insert's menu, with what others add (Insert Copied Cells) at the top. */
export function insertMenu(store: SheetsStore, extra: MenuEntry[] = []): MenuEntry[] {
  return [
    ...extra,
    { label: 'Insert Cells...', onSelect: () => store.getState().openDialog(INSERT_CELLS) },
    { label: 'Insert Sheet Rows', onSelect: () => insertLines(store, 'rows') },
    { label: 'Insert Sheet Columns', onSelect: () => insertLines(store, 'cols') },
    { type: 'separator' },
    { label: 'Insert Sheet', disabled: sheetsFixed(store), onSelect: () => insertSheet(store) },
  ];
}

/** Delete Sheet: the sheet showing, but never the last visible one. */
export function deleteActiveSheet(store: SheetsStore): void {
  const state = store.getState();
  if (visibleSheets(state.engine.workbook).length < 2) showAlert(store, LAST_SHEET);
  else deleteSheet(store, state.activeSheet);
}

/** Delete's menu. */
export function deleteMenu(store: SheetsStore): MenuEntry[] {
  return [
    { label: 'Delete Cells...', onSelect: () => store.getState().openDialog(DELETE_CELLS) },
    { label: 'Delete Sheet Rows', onSelect: () => deleteLines(store, 'rows') },
    { label: 'Delete Sheet Columns', onSelect: () => deleteLines(store, 'cols') },
    { type: 'separator' },
    {
      label: 'Delete Sheet',
      disabled: sheetsFixed(store),
      onSelect: () => deleteActiveSheet(store),
    },
  ];
}

/** Clear Contents, from a right-click menu. */
function clearContents(store: SheetsStore): void {
  const state = store.getState();
  state.transact('Clear', (tx) => tx.clearContents(state.activeSheet, state.selection.ranges));
}

/** What Insert and Delete add to the column and row header menus. */
export function cellsHeaderMenu(store: SheetsStore, axis: LineAxis): MenuEntry[] {
  return [
    { label: 'Insert', onSelect: () => insertLines(store, axis) },
    { label: 'Delete', onSelect: () => deleteLines(store, axis) },
    { label: 'Clear Contents', onSelect: () => clearContents(store) },
  ];
}

/** And to the cells' menu: whole rows or columns go straight away, else a dialog asks which way. */
export function cellsMenu(store: SheetsStore): MenuEntry[] {
  return [
    { label: 'Insert...', onSelect: () => insertOrAsk(store, true) },
    { label: 'Delete...', onSelect: () => insertOrAsk(store, false) },
    { label: 'Clear Contents', onSelect: () => clearContents(store) },
  ];
}
