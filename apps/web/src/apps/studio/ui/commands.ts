/**
 * Puts Studio's menus in the menu bar and answers their shortcuts.
 */
import { useMemo } from 'react';

import { useAppMenus } from '@/shell/menubar/app-menus';

import { buildMenus, menuKey } from '../commands/menus';
import { findShortcut, toMenuBar } from '../commands/shortcuts';
import { useStudio } from '../state/store';
import type { ToolApi } from '../tools/types';

export function useStudioCommands(api: ToolApi) {
  const key = useStudio(menuKey);
  // Rebuilt when what the menus show changes; `key` stands for that state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const menus = useMemo(() => buildMenus(api), [api, key]);
  const bar = useMemo(() => toMenuBar(menus), [menus]);
  useAppMenus(api.windowId, bar);

  return useMemo(
    () => ({
      /** Runs the command a key press is the shortcut for; true if there was one. */
      handleShortcut: (event: KeyboardEvent): boolean => {
        const action = findShortcut(buildMenus(api), event);
        if (!action?.onSelect) return false;
        action.onSelect();
        return true;
      },
    }),
    [api],
  );
}
