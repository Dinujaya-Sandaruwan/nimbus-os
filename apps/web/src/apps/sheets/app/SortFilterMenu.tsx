import { ArrowUpDown } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { clearAutoFilter, reapplyFilter, toggleAutoFilter } from '../features/filter';
import { openSortDialog, quickSort } from '../features/sort';
import { activeSheetOf, type SheetsStore, useSheetsStore } from '../shared/store/store';

/** Home > Editing > Sort & Filter's entries: the sort feature's sorts, then the filter's. */
function sortFilterMenu(store: SheetsStore): MenuEntry[] {
  const sheet = activeSheetOf(store.getState());
  const filter = sheet.autoFilter;
  const filtered = filter
    ? filter.columns.some((column) => column.criteria !== undefined)
    : sheet.filteredRows !== undefined;
  return [
    { label: 'Sort A to Z', onSelect: () => quickSort(store, 'ascending') },
    { label: 'Sort Z to A', onSelect: () => quickSort(store, 'descending') },
    { label: 'Custom Sort...', onSelect: () => openSortDialog(store) },
    { type: 'separator' },
    {
      label: 'Filter',
      shortcut: 'Ctrl+Shift+L',
      checked: filter !== undefined,
      onSelect: () => toggleAutoFilter(store),
    },
    { label: 'Clear', disabled: !filtered, onSelect: () => clearAutoFilter(store) },
    { label: 'Reapply', disabled: !filter, onSelect: () => reapplyFilter(store) },
  ];
}

/** Home > Editing's Sort & Filter: a menu of what Data's Sort & Filter group does. */
export function SortFilterButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Sort & Filter"
      icon={<ArrowUpDown size={22} />}
      size="large"
      tip="Sort & Filter: organize your data so it's easier to analyze. Sort it, or filter it to show only what you want."
      menu={() => sortFilterMenu(store)}
    />
  );
}
