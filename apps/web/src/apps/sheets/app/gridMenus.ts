import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { cellsHeaderMenu } from '../features/cells/cellsMenu';
import { sizingMenu } from '../features/sizing/sizingMenu';
import type { LineAxis } from '../shared/store/sizing';
import type { SheetsStore } from '../shared/store/store';

/**
 * What right-clicking a column letter or row number offers: each feature
 * gives a section, in this order, with a separator between. A feature
 * adds its items by exporting a section and listing it here.
 */
const HEADER_SECTIONS: readonly ((store: SheetsStore, axis: LineAxis) => MenuEntry[])[] = [
  cellsHeaderMenu,
  sizingMenu,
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
