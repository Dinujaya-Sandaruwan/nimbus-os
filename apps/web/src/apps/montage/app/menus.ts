/**
 * The menu bar while a Montage window is focused, put together from the
 * features' menus.
 */
import {
  captionExportEntries,
  captionImportEntries,
  captionSequenceEntries,
} from '../features/captions/menu';
import { exportFileEntries } from '../features/export/menu';
import { fileEntries } from '../features/file/menu';
import { helpMenu } from '../features/help/menu';
import { historyEntries } from '../features/history/menu';
import { viewMenu } from '../features/monitors/menu';
import { projectFileEntries } from '../features/project/menu';
import {
  newSequenceEntries,
  preferencesEditEntries,
  sequenceSettingsEntries,
  settingsFileEntries,
} from '../features/settings/menu';
import { clipMenu, markerMenu, sequenceMenu, timelineEditEntries } from '../features/timeline/menu';
import { windowMenu, type WindowMenuContext } from '../features/workspace/menu';
import type { WorkspaceState } from '../features/workspace/store';
import type { MontageEntry, MontageMenu } from '../shared/commands/shortcuts';
import type { Montage, MontageStore } from '../shared/store/store';

/** What the menus show; they're rebuilt only when this changes. */
export function menuKey(state: Montage): string {
  return [
    state.history.index,
    state.history.entries.length,
    state.focusedPanel,
    state.selectedItems.join(','),
    state.selectedClips.join(','),
    state.selectedTransition,
    state.selectedCaptions.join(','),
    state.clipboard !== null,
    state.activeSequenceId,
    state.snapping,
    state.linkedSelection,
    state.tool,
    state.source.itemId,
    state.playback?.monitor,
    state.monitors.source,
    state.monitors.program,
  ]
    .map((part) => (typeof part === 'object' ? JSON.stringify(part) : String(part)))
    .join('|');
}

/** `menu` with `entries` added at the end, and `first` at the start. */
function withEntries(
  menu: MontageMenu,
  entries: MontageEntry[],
  first: MontageEntry[] = [],
): MontageMenu {
  return { ...menu, entries: [...first, ...menu.entries, ...entries] };
}

export function buildMenus(
  store: MontageStore,
  windowId: string,
  workspace: WorkspaceState,
  context: WindowMenuContext,
): MontageMenu[] {
  const state = store.getState();
  return [
    {
      label: 'File',
      entries: [
        ...fileEntries(store, windowId),
        { type: 'separator' },
        ...projectFileEntries(store, windowId, newSequenceEntries(store)),
        ...captionImportEntries(store, windowId),
        { type: 'separator' },
        ...exportFileEntries(store, captionExportEntries(store, windowId)),
        { type: 'separator' },
        ...settingsFileEntries(store),
      ],
    },
    {
      label: 'Edit',
      replace: true,
      entries: [
        ...historyEntries(state),
        { type: 'separator' },
        ...timelineEditEntries(store),
        { type: 'separator' },
        ...preferencesEditEntries(store),
      ],
    },
    clipMenu(store),
    withEntries(
      sequenceMenu(store),
      [{ type: 'separator' }, ...captionSequenceEntries(store)],
      [...sequenceSettingsEntries(store), { type: 'separator' }],
    ),
    markerMenu(store),
    viewMenu(store),
    windowMenu(workspace, context),
    helpMenu(store),
  ];
}
