import type { MenuEntry } from '@/shell/menu/types';

import type { SheetsStore } from '../../shared/store/store';

import { openSortDialog, quickSort } from './sortCommands';

/** The cell right-click menu's Sort entries, keyed on the active cell's column. */
export function sortCellMenu(store: SheetsStore): MenuEntry[] {
  return [
    { label: 'Sort A to Z', onSelect: () => quickSort(store, 'ascending') },
    { label: 'Sort Z to A', onSelect: () => quickSort(store, 'descending') },
    { type: 'separator' },
    { label: 'Put Selected Cell Color On Top', onSelect: () => quickSort(store, 'cellColor') },
    { label: 'Put Selected Font Color On Top', onSelect: () => quickSort(store, 'fontColor') },
    { label: 'Put Selected Cell Icon On Top', onSelect: () => quickSort(store, 'icon') },
    { type: 'separator' },
    { label: 'Custom Sort...', onSelect: () => openSortDialog(store) },
  ];
}
