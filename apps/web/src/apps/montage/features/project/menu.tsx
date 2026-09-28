/** The Project panel's context menus and its File menu entries. */
import type { MenuEntry } from '@/shell/menu/types';

import type { MontageEntry } from '../../shared/commands/shortcuts';
import { LABELS, type LabelColor } from '../../shared/model/labels';
import type { Id } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { chooseImport, deleteSelected, makeBin } from './actions';
import { setLabel } from './items';
import styles from './Project.module.css';

function labelEntries(store: MontageStore, ids: readonly Id[]): MenuEntry[] {
  const { project } = store.getState();
  const labels = new Set(ids.map((id) => project.items[id]?.label));
  return (Object.keys(LABELS) as LabelColor[]).map((label) => ({
    label: LABELS[label].name,
    icon: <span className={styles.swatch} style={{ background: LABELS[label].color }} />,
    checked: labels.size === 1 && labels.has(label),
    onSelect: () => {
      const state = store.getState();
      state.commit('Label', setLabel(state.project, ids, label));
    },
  }));
}

/** Entries for right-clicking the panel's empty space. */
export function backgroundMenu(store: MontageStore, windowId: string): MenuEntry[] {
  return [
    {
      label: 'New Bin',
      onSelect: () => {
        makeBin(store);
      },
    },
    { type: 'separator' },
    { label: 'Import…', onSelect: () => void chooseImport(store, windowId) },
  ];
}

/** Entries for right-clicking the selected items. */
export function itemMenu(store: MontageStore, windowId: string): MenuEntry[] {
  const { selectedItems } = store.getState();
  return [
    {
      label: 'Rename',
      disabled: selectedItems.length !== 1,
      onSelect: () => {
        store.getState().set({ renamingItem: selectedItems[0] ?? null });
      },
    },
    { label: 'Label', submenu: labelEntries(store, selectedItems) },
    { type: 'separator' },
    ...backgroundMenu(store, windowId),
    { type: 'separator' },
    {
      label: 'Clear',
      danger: true,
      onSelect: () => void deleteSelected(store, windowId),
    },
  ];
}

/** File menu entries for importing and making bins. */
export function projectFileEntries(store: MontageStore, windowId: string): MontageEntry[] {
  return [
    {
      label: 'New',
      submenu: [
        {
          label: 'Bin',
          keys: ['Ctrl+/'],
          onSelect: () => {
            makeBin(store);
          },
        },
      ],
    },
    { type: 'separator' },
    { label: 'Import…', keys: ['Ctrl+I'], onSelect: () => void chooseImport(store, windowId) },
  ];
}
