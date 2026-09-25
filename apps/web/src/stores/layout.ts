import { create } from 'zustand';

import type { Bounds } from '@/shell/window/geometry';

import { useSettingsStore, type SettingsState } from './settings';

export const MENUBAR_HEIGHT = 28;
/** Padding inside the dock panel plus its distance from the screen edge. */
const DOCK_CHROME = 8 * 2 + 8;

interface LayoutState {
  viewport: { width: number; height: number };
  setViewport: (width: number, height: number) => void;
}

export const useLayoutStore = create<LayoutState>()((set) => ({
  viewport: { width: window.innerWidth, height: window.innerHeight },
  setViewport: (width, height) => set({ viewport: { width, height } }),
}));

window.addEventListener('resize', () => {
  useLayoutStore.getState().setViewport(window.innerWidth, window.innerHeight);
});

type DockSettings = Pick<SettingsState, 'dockSize' | 'dockPosition' | 'dockAutohide'>;

/** Screen space available to windows: below the menu bar, beside the dock. */
export function computeWorkArea(
  viewport: { width: number; height: number },
  dock: DockSettings,
): Bounds {
  const reserve = dock.dockAutohide ? 0 : dock.dockSize + DOCK_CHROME;
  const area = {
    x: 0,
    y: MENUBAR_HEIGHT,
    width: viewport.width,
    height: viewport.height - MENUBAR_HEIGHT,
  };
  if (dock.dockPosition === 'bottom') area.height -= reserve;
  if (dock.dockPosition === 'left') {
    area.x += reserve;
    area.width -= reserve;
  }
  if (dock.dockPosition === 'right') area.width -= reserve;
  return area;
}

export function getWorkArea(): Bounds {
  return computeWorkArea(useLayoutStore.getState().viewport, useSettingsStore.getState());
}

export function useWorkArea(): Bounds {
  const viewport = useLayoutStore((s) => s.viewport);
  const dockSize = useSettingsStore((s) => s.dockSize);
  const dockPosition = useSettingsStore((s) => s.dockPosition);
  const dockAutohide = useSettingsStore((s) => s.dockAutohide);
  return computeWorkArea(viewport, { dockSize, dockPosition, dockAutohide });
}
