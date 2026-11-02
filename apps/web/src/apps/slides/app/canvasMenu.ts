/** The right-click menu on the slide. */
import type { MenuEntry } from '@/shell/menu/types';

import {
  applyLayout,
  copySelected,
  cutSelected,
  deleteSelected,
  duplicateSelected,
  groupSelected,
  orderSelected,
  pasteElements,
  resetSlides,
  selectAll,
  ungroupSelected,
  type Store,
} from '../shared/store/ops';
import { currentSurface } from '../shared/store/store';

export function canvasMenu(store: Store): MenuEntry[] {
  const state = store.getState();
  const surface = currentSurface(state);
  const selected = state.selection.flatMap((id) =>
    surface.elements.filter((each) => each.id === id),
  );
  const some = selected.length > 0;
  const layouts = state.deck.layouts;
  const entries: MenuEntry[] = [
    { label: 'Cut', shortcut: 'Ctrl+X', disabled: !some, onSelect: () => cutSelected(store) },
    { label: 'Copy', shortcut: 'Ctrl+C', disabled: !some, onSelect: () => copySelected(store) },
    { label: 'Paste', shortcut: 'Ctrl+V', onSelect: () => pasteElements(store) },
  ];
  if (some) {
    entries.push(
      { label: 'Duplicate', shortcut: 'Ctrl+D', onSelect: () => duplicateSelected(store) },
      { label: 'Delete', shortcut: 'Delete', onSelect: () => deleteSelected(store) },
      { type: 'separator' },
      {
        label: 'Group',
        submenu: [
          {
            label: 'Group',
            shortcut: 'Ctrl+G',
            disabled: selected.length < 2,
            onSelect: () => groupSelected(store),
          },
          {
            label: 'Ungroup',
            shortcut: 'Ctrl+Shift+G',
            disabled: !selected.some((each) => each.kind === 'group'),
            onSelect: () => ungroupSelected(store),
          },
        ],
      },
      {
        label: 'Order',
        submenu: [
          {
            label: 'Bring to Front',
            onSelect: () => orderSelected(store, 'front', 'Bring to Front'),
          },
          {
            label: 'Bring Forward',
            onSelect: () => orderSelected(store, 'forward', 'Bring Forward'),
          },
          {
            label: 'Send Backward',
            onSelect: () => orderSelected(store, 'backward', 'Send Backward'),
          },
          { label: 'Send to Back', onSelect: () => orderSelected(store, 'back', 'Send to Back') },
        ],
      },
      { type: 'separator' },
      { label: 'Format…', onSelect: () => state.set({ pane: 'format' }) },
    );
    return entries;
  }
  entries.push(
    { type: 'separator' },
    { label: 'Select All', shortcut: 'Ctrl+A', onSelect: () => selectAll(store) },
  );
  if (state.view === 'normal')
    entries.push(
      {
        label: 'Layout',
        submenu: layouts.map((layout) => ({
          label: layout.name,
          onSelect: () => applyLayout(store, layout.id),
        })),
      },
      { label: 'Reset Slide', onSelect: () => resetSlides(store) },
    );
  entries.push({ label: 'Format Background…', onSelect: () => state.set({ pane: 'background' }) });
  return entries;
}
