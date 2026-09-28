/** The File and Edit menus' settings entries. */
import type { MontageEntry } from '../../shared/commands/shortcuts';
import type { MontageStore } from '../../shared/store/store';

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
