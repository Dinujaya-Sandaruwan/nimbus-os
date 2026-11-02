import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { cellsHeaderMenu, cellsMenu } from '../features/cells/cellsMenu';
import { clipboardMenu } from '../features/clipboard/clipboardMenu';
import { selectedCellFilterMenu } from '../features/filter';
import { linkMenu } from '../features/links';
import { noteMenu } from '../features/notes';
import { openFormatCells } from '../features/format/cells/formatCells';
import { NEW_NAME } from '../features/names/nameDialogs';
import { sizingMenu } from '../features/sizing/sizingMenu';
import { sortCellMenu } from '../features/sort';
import type { LineAxis } from '../shared/store/sizing';
import type { SheetsStore } from '../shared/store/store';

/** Format Cells, which every right-click menu on the grid offers. */
function formatMenu(store: SheetsStore): MenuEntry[] {
  return [{ label: 'Format Cells...', shortcut: 'Ctrl+1', onSelect: () => openFormatCells(store) }];
}

/**
 * What right-clicking a column letter or row number offers: each feature
 * gives a section, in this order, with a separator between. A feature
 * adds its items by exporting a section and listing it here.
 */
const HEADER_SECTIONS: readonly ((store: SheetsStore, axis: LineAxis) => MenuEntry[])[] = [
  clipboardMenu,
  cellsHeaderMenu,
  formatMenu,
  sizingMenu,
];

/** And right-clicking the cells, in Excel's order. */
const CELL_SECTIONS: readonly ((store: SheetsStore) => MenuEntry[])[] = [
  clipboardMenu,
  cellsMenu,
  (store) => [
    { label: 'Filter', submenu: selectedCellFilterMenu(store) },
    { label: 'Sort', submenu: sortCellMenu(store) },
  ],
  noteMenu,
  (store) => [
    ...formatMenu(store),
    { label: 'Define Name...', onSelect: () => store.getState().openDialog(NEW_NAME) },
    ...linkMenu(store),
  ],
];

/** Joins sections with separators, dropping empty ones. */
export function joinSections(sections: readonly MenuEntry[][]): MenuEntry[] {
  return sections
    .filter((section) => section.length > 0)
    .flatMap((section, index) => (index ? [{ type: 'separator' } as const, ...section] : section));
}

/** Opens the header menu at the pointer, for the selection the press made. */
export function openHeaderMenu(store: SheetsStore, axis: LineAxis, event: React.MouseEvent): void {
  openContextMenu(event, joinSections(HEADER_SECTIONS.map((section) => section(store, axis))));
}

/**
 * Opens the cells' menu at the pointer, for the selection the press made;
 * not while a cell is being edited, nor over something with its own menu.
 */
export function openCellMenu(store: SheetsStore, event: React.MouseEvent): void {
  if (event.defaultPrevented || store.getState().edit) return;
  openContextMenu(event, joinSections(CELL_SECTIONS.map((section) => section(store))));
}
