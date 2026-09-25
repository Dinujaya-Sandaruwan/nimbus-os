import { useEffect } from 'react';
import { create } from 'zustand';

import type { MenuEntry } from '../menu/types';

export interface MenuBarMenu {
  label: string;
  entries: MenuEntry[];
  /** Replace a default menu with the same label instead of extending it. */
  replace?: boolean;
}

/** Extra menus contributed by app windows, keyed by window id. */
export const useAppMenusStore = create<{ menus: Record<string, MenuBarMenu[]> }>()(() => ({
  menus: {},
}));

/**
 * Lets an app add menus (or entries to the default File, Edit and View
 * menus) while its window is focused. Menus with a default label are
 * prepended to that menu's entries (or replace it when `replace` is set);
 * other labels become new menus.
 */
export function useAppMenus(windowId: string, menus: MenuBarMenu[]): void {
  useEffect(() => {
    useAppMenusStore.setState((s) => ({ menus: { ...s.menus, [windowId]: menus } }));
  }, [windowId, menus]);

  useEffect(
    () => () => {
      useAppMenusStore.setState((s) => {
        const { [windowId]: _removed, ...menus } = s.menus;
        return { menus };
      });
    },
    [windowId],
  );
}

/** Merges app-provided menus into the default menu bar menus. */
export function mergeMenus(defaults: MenuBarMenu[], extra: MenuBarMenu[] = []): MenuBarMenu[] {
  const result = defaults.map((menu) => ({ ...menu, entries: [...menu.entries] }));
  for (const menu of extra) {
    const existing = result.find((m) => m.label === menu.label);
    if (existing) {
      existing.entries = menu.replace
        ? [...menu.entries]
        : [...menu.entries, { type: 'separator' }, ...existing.entries];
    } else {
      // App specific menus go before Window and Help.
      const windowIndex = result.findIndex((m) => m.label === 'Window');
      result.splice(windowIndex === -1 ? result.length : windowIndex, 0, menu);
    }
  }
  return result;
}
