import type { MenuEntry } from '@/shell/menu/types';

import {
  clearAll,
  clearComments,
  clearFormats,
  clearLinks,
  clearNotes,
} from '../../shared/store/clearing';
import type { SheetsStore } from '../../shared/store/store';

/** What Home's Clear can take away from the selected cells. */
export type ClearKind =
  'all' | 'formats' | 'contents' | 'notes' | 'hyperlinks' | 'removeHyperlinks';

const LABELS: Record<ClearKind, string> = {
  all: 'Clear All',
  formats: 'Clear Formats',
  contents: 'Clear Contents',
  notes: 'Clear Comments and Notes',
  hyperlinks: 'Clear Hyperlinks',
  removeHyperlinks: 'Remove Hyperlinks',
};

/** Clears the selection as Home > Clear's item does, in one undoable step. */
export function clearSelection(store: SheetsStore, kind: ClearKind): void {
  const state = store.getState();
  if (state.edit) return;
  const { activeSheet: sheetId, selection } = state;
  state.transact(LABELS[kind], (tx) => {
    if (kind === 'all') clearAll(tx, sheetId, selection.ranges);
    else if (kind === 'formats') clearFormats(tx, sheetId, selection.ranges);
    else if (kind === 'contents') tx.clearContents(sheetId, selection.ranges);
    else if (kind === 'notes') {
      clearNotes(tx, sheetId, selection.ranges);
      clearComments(tx, sheetId, selection.ranges);
    } else {
      clearLinks(tx, sheetId, selection.ranges);
      if (kind === 'removeHyperlinks') clearFormats(tx, sheetId, selection.ranges);
    }
  });
}

/**
 * Home > Clear's menu, in Excel's order. Clear Hyperlinks keeps the
 * cells' link formatting; Remove Hyperlinks takes it off too.
 */
export function clearMenu(store: SheetsStore): MenuEntry[] {
  return [
    { label: 'Clear All', onSelect: () => clearSelection(store, 'all') },
    { label: 'Clear Formats', onSelect: () => clearSelection(store, 'formats') },
    { label: 'Clear Contents', onSelect: () => clearSelection(store, 'contents') },
    { label: 'Clear Comments and Notes', onSelect: () => clearSelection(store, 'notes') },
    { type: 'separator' },
    { label: 'Clear Hyperlinks', onSelect: () => clearSelection(store, 'hyperlinks') },
    { label: 'Remove Hyperlinks', onSelect: () => clearSelection(store, 'removeHyperlinks') },
  ];
}
