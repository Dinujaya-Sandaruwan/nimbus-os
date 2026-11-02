/** The File and Edit menus' settings entries. */
import { active } from '../../shared/commands/sequence';
import type { MontageEntry } from '../../shared/commands/shortcuts';
import type { MontageStore } from '../../shared/store/store';

/** File › New › Sequence, first in the New submenu. */
export function newSequenceEntries(store: MontageStore): MontageEntry[] {
  return [
    {
      label: 'Sequence…',
      keys: ['Ctrl+N'],
      onSelect: () => {
        store.getState().set({ dialog: { kind: 'new-sequence' } });
      },
    },
  ];
}

/** Sequence › Sequence Settings, first in the Sequence menu. */
export function sequenceSettingsEntries(store: MontageStore): MontageEntry[] {
  return [
    {
      label: 'Sequence Settings…',
      disabled: !active(store),
      onSelect: () => {
        store.getState().set({ dialog: { kind: 'sequence-settings' } });
      },
    },
  ];
}

/** Edit › Preferences, as in Premiere. */
export function preferencesEditEntries(store: MontageStore): MontageEntry[] {
  return [
    {
      label: 'Preferences…',
      onSelect: () => {
        store.getState().set({ dialog: { kind: 'preferences' } });
      },
    },
  ];
}

export function settingsFileEntries(store: MontageStore): MontageEntry[] {
  return [
    {
      label: 'Project Settings…',
      onSelect: () => {
        store.getState().set({ dialog: { kind: 'project-settings' } });
      },
    },
  ];
}
