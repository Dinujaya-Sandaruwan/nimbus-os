/**
 * The menu bar while a Montage window is focused, put together from the
 * features' menus.
 */
import { historyEntries } from '../features/history/menu';
import { windowMenu, type WindowMenuContext } from '../features/workspace/menu';
import type { WorkspaceState } from '../features/workspace/store';
import type { MontageMenu } from '../shared/commands/shortcuts';
import type { Montage } from '../shared/store/store';

/** What the menus show; they're rebuilt only when this changes. */
export function menuKey(state: Montage): string {
  return [state.history.index, state.history.entries.length, state.focusedPanel].join('|');
}

export function buildMenus(
  state: Montage,
  workspace: WorkspaceState,
  context: WindowMenuContext,
): MontageMenu[] {
  return [{ label: 'Edit', entries: historyEntries(state) }, windowMenu(workspace, context)];
}
