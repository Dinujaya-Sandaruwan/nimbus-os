/** File menu entries for opening and saving the project. */
import { launchApp } from '@/system/launch';

import type { MontageEntry } from '../../shared/commands/shortcuts';
import { isDirty, type MontageStore } from '../../shared/store/store';
import { openProject, revertProject, saveProject, saveProjectAs } from './actions';

export function fileEntries(store: MontageStore, windowId: string): MontageEntry[] {
  const state = store.getState();
  return [
    {
      label: 'New Project',
      keys: ['Ctrl+Alt+N'],
      onSelect: () => {
        launchApp('montage');
      },
    },
    {
      label: 'Open Project…',
      keys: ['Ctrl+O'],
      onSelect: () => void openProject(store, windowId),
    },
    { type: 'separator' },
    { label: 'Save', keys: ['Ctrl+S'], onSelect: () => void saveProject(store, windowId) },
    {
      label: 'Save As…',
      keys: ['Ctrl+Shift+S'],
      onSelect: () => void saveProjectAs(store, windowId),
    },
    {
      label: 'Revert',
      disabled: !state.path || !isDirty(state),
      onSelect: () => void revertProject(store, windowId),
    },
  ];
}
