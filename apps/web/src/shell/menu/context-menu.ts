import { create } from 'zustand';

import type { MenuEntry } from './types';

interface ContextMenuState {
  menu: { x: number; y: number; entries: MenuEntry[] } | null;
  open: (point: { x: number; y: number }, entries: MenuEntry[]) => void;
  close: () => void;
}

export const useContextMenu = create<ContextMenuState>()((set) => ({
  menu: null,
  open: (point, entries) => set({ menu: { x: point.x, y: point.y, entries } }),
  close: () => set({ menu: null }),
}));

/** Shows a context menu at the pointer; call from an onContextMenu handler. */
export function openContextMenu(event: React.MouseEvent | MouseEvent, entries: MenuEntry[]): void {
  event.preventDefault();
  event.stopPropagation();
  useContextMenu.getState().open({ x: event.clientX + 1, y: event.clientY + 1 }, entries);
}
