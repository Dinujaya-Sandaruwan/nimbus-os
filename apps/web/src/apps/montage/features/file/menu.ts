/** File menu entries for opening and saving the project. */
import { basename, dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import type { MontageEntry } from '../../shared/commands/shortcuts';
import { isDirty, type MontageStore } from '../../shared/store/store';
import { openProject, openProjectAt, revertProject, saveProject, saveProjectAs } from './actions';
import { useRecentProjects } from './recent';

function recentEntries(store: MontageStore, windowId: string): MontageEntry[] {
  const { paths, clear } = useRecentProjects.getState();
  if (!paths.length)
    return [{ label: 'No Recent Projects', disabled: true, onSelect: () => undefined }];
  // Folders tell apart projects with the same name.
  const names = paths.map(basename);
  const twice = new Set(names.filter((name, i) => names.indexOf(name) !== i));
  return [
    ...paths.map((path, i) => ({
      label: twice.has(names[i] ?? '')
        ? `${names[i] ?? ''} — ${dirname(path)}`
        : (names[i] ?? path),
      onSelect: () => void openProjectAt(store, windowId, path),
    })),
    { type: 'separator' },
    { label: 'Clear Recent Projects', onSelect: clear },
  ];
}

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
    { label: 'Open Recent', submenu: recentEntries(store, windowId) },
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
