/** Montage's part of the Help menu. */
import type { MontageMenu } from '../../shared/commands/shortcuts';
import type { MontageStore } from '../../shared/store/store';

export function helpMenu(store: MontageStore): MontageMenu {
  return {
    label: 'Help',
    replace: true,
    entries: [
      {
        label: 'Keyboard Shortcuts',
        keys: ['Ctrl+Alt+K'],
        onSelect: () => {
          store.getState().set({ dialog: { kind: 'keyboard-shortcuts' } });
        },
      },
    ],
  };
}
