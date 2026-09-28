/** Undo and Redo, at the top of the Edit menu. */
import { canRedo, canUndo } from '../../shared/history';
import type { MontageEntry } from '../../shared/commands/shortcuts';
import type { Montage } from '../../shared/store/store';

export function historyEntries(state: Montage): MontageEntry[] {
  const { entries, index } = state.history;
  const next = entries[index + 1];
  const current = entries[index];
  return [
    {
      label: canUndo(state.history) && current ? `Undo ${current.label}` : 'Undo',
      keys: ['Ctrl+Z'],
      disabled: !canUndo(state.history),
      onSelect: state.undo,
    },
    {
      label: canRedo(state.history) && next ? `Redo ${next.label}` : 'Redo',
      keys: ['Ctrl+Shift+Z'],
      disabled: !canRedo(state.history),
      onSelect: state.redo,
    },
  ];
}
