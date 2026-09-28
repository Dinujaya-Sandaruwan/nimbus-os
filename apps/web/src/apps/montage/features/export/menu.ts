/** File › Export. */
import type { MontageEntry } from '../../shared/commands/shortcuts';
import { getSequence } from '../../shared/model/lookup';
import type { MontageStore } from '../../shared/store/store';

export function exportFileEntries(store: MontageStore): MontageEntry[] {
  const { project, activeSequenceId } = store.getState();
  const open = getSequence(project, activeSequenceId) !== null;
  return [
    {
      label: 'Export',
      submenu: [
        {
          label: 'Media…',
          keys: ['Ctrl+M'],
          disabled: !open,
          onSelect: () => {
            store.getState().set({ dialog: { kind: 'export-media' } });
          },
        },
      ],
    },
  ];
}
