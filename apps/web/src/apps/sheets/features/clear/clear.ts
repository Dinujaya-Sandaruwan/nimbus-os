import type { MenuEntry } from '@/shell/menu/types';

import { clearAll, clearFormats } from '../../shared/store/clearing';
import type { SheetsStore } from '../../shared/store/store';

/** What Home's Clear can take away from the selected cells. */
export type ClearKind = 'all' | 'formats' | 'contents';

const LABELS: Record<ClearKind, string> = {
  all: 'Clear All',
  formats: 'Clear Formats',
  contents: 'Clear Contents',
};

/** Clears the selection as Home > Clear's item does, in one undoable step. */
export function clearSelection(store: SheetsStore, kind: ClearKind): void {
  const state = store.getState();
  if (state.edit) return;
  const { activeSheet: sheetId, selection } = state;
  state.transact(LABELS[kind], (tx) => {
    if (kind === 'all') clearAll(tx, sheetId, selection.ranges);
    else if (kind === 'formats') clearFormats(tx, sheetId, selection.ranges);
    else tx.clearContents(sheetId, selection.ranges);
  });
}

/**
 * Home > Clear's menu, in Excel's order. Sheets keeps no comments, notes
 * or hyperlinks yet, so their items show greyed.
 */
export function clearMenu(store: SheetsStore): MenuEntry[] {
  return [
    { label: 'Clear All', onSelect: () => clearSelection(store, 'all') },
    { label: 'Clear Formats', onSelect: () => clearSelection(store, 'formats') },
    { label: 'Clear Contents', onSelect: () => clearSelection(store, 'contents') },
    { label: 'Clear Comments and Notes', disabled: true },
    { type: 'separator' },
    { label: 'Clear Hyperlinks', disabled: true },
    { label: 'Remove Hyperlinks', disabled: true },
  ];
}
