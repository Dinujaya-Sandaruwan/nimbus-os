/** File › Export; `more` adds other features' exports to its submenu. */
import { active } from '../../shared/commands/sequence';
import type { MontageEntry } from '../../shared/commands/shortcuts';
import { getSequence } from '../../shared/model/lookup';
import type { MontageStore } from '../../shared/store/store';

export function exportFileEntries(store: MontageStore, more: MontageEntry[] = []): MontageEntry[] {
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
        {
          label: 'Frame…',
          keys: ['Ctrl+Shift+E'],
          disabled: !open,
          onSelect: () => {
            const current = active(store);
            if (current)
              store.getState().set({
                dialog: { kind: 'export-frame', frame: current.view.playhead },
              });
          },
        },
        ...more,
      ],
    },
  ];
}
