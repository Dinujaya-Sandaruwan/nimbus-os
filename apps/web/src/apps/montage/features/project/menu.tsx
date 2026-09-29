/** The Project panel's context menus and its File menu entries. */
import type { MenuEntry } from '@/shell/menu/types';

import type { MontageEntry } from '../../shared/commands/shortcuts';
import { LABELS, type LabelColor } from '../../shared/model/labels';
import type { Id } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import {
  canCreateMultiCamera,
  canCreateProxies,
  canDetachProxies,
  canMakeSubclip,
  canSequenceFromClip,
  chooseImport,
  createProxies,
  deleteSelected,
  detachSelectedProxies,
  linkMedia,
  makeBin,
  makeSubclipOf,
  newSequenceFromClip,
  openMultiCamera,
} from './actions';
import { GENERATORS } from './generated';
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

/** One entry per kind of item Montage makes, each opening New Item for it. */
function generatedEntries(store: MontageStore): MenuEntry[] {
  return GENERATORS.map(({ kind, name }) => ({
    label: `${name}…`,
    onSelect: () => {
      store.getState().set({ dialog: { kind: 'new-item', generator: kind } });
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
    { label: 'New Item', submenu: generatedEntries(store) },
    { type: 'separator' },
    { label: 'Import…', onSelect: () => void chooseImport(store, windowId) },
  ];
}

/** Entries for right-clicking the selected items; `offline` is the items whose files are missing. */
export function itemMenu(
  store: MontageStore,
  windowId: string,
  offline: ReadonlySet<Id>,
): MenuEntry[] {
  const { selectedItems } = store.getState();
  const missing = selectedItems.filter((id) => offline.has(id));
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
    {
      label: 'Link Media…',
      disabled: missing.length !== 1,
      onSelect: () => {
        const [id] = missing;
        if (id) void linkMedia(store, id, offline, windowId);
      },
    },
    {
      label: 'Make Subclip',
      disabled: !canMakeSubclip(store),
      onSelect: () => {
        makeSubclipOf(store);
      },
    },
    {
      label: 'New Sequence From Clip',
      disabled: !canSequenceFromClip(store),
      onSelect: () => {
        newSequenceFromClip(store);
      },
    },
    {
      label: 'Create Multi-Camera Source Sequence…',
      disabled: !canCreateMultiCamera(store),
      onSelect: () => {
        openMultiCamera(store);
      },
    },
    {
      label: 'Proxy',
      submenu: [
        {
          label: 'Create Proxies',
          disabled: !canCreateProxies(store),
          onSelect: () => void createProxies(store, windowId),
        },
        {
          label: 'Detach Proxies',
          disabled: !canDetachProxies(store),
          onSelect: () => {
            detachSelectedProxies(store);
          },
        },
      ],
    },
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

/**
 * File menu entries for importing and making bins and sequences; `more`
 * goes first in the New submenu.
 */
export function projectFileEntries(
  store: MontageStore,
  windowId: string,
  more: MontageEntry[] = [],
): MontageEntry[] {
  return [
    {
      label: 'New',
      submenu: [
        ...more,
        {
          label: 'Bin',
          keys: ['Ctrl+/'],
          onSelect: () => {
            makeBin(store);
          },
        },
        {
          label: 'Sequence From Clip',
          disabled: !canSequenceFromClip(store),
          onSelect: () => {
            newSequenceFromClip(store);
          },
        },
        { type: 'separator' },
        ...generatedEntries(store),
      ],
    },
    { type: 'separator' },
    { label: 'Import…', keys: ['Ctrl+I'], onSelect: () => void chooseImport(store, windowId) },
  ];
}
