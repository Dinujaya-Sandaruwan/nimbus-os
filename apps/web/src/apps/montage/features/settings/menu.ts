/** The File menu's settings entries. */
import type { MontageEntry } from '../../shared/commands/shortcuts';
import type { MontageStore } from '../../shared/store/store';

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
