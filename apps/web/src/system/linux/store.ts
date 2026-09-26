/**
 * What the desktop knows about Linux apps: the installed ones (from their
 * desktop entries), and the X windows and popups of those running.
 */
import { create } from 'zustand';

import type { DesktopEntry } from './desktop-entry';
import type { XRect, XWindowInfo } from './protocol';

export type LinuxStatus = 'stopped' | 'starting' | 'running' | 'failed';

export interface LinuxWindow {
  info: XWindowInfo;
  /** The app it belongs to (see matchApp). */
  appId: string;
  /** Its Nimbus window, once opened. */
  windowId: string | null;
}

/** An app made up for windows no installed app claims, named after their class. */
export interface WindowApp {
  id: string;
  name: string;
}

/** A program asked to move or resize its window with the pointer. */
export interface MoveRequest {
  xid: number;
  /** 0-7: resize edges clockwise from top left; 8: move. */
  edge: number;
  at: number;
}

interface LinuxState {
  status: LinuxStatus;
  error: string | null;
  /** Installed apps, and their icons as image URLs. */
  entries: DesktopEntry[];
  icons: Record<string, string>;
  /** The X screen size. */
  screen: { width: number; height: number } | null;
  windows: Record<number, LinuxWindow>;
  windowApps: Record<string, WindowApp>;
  /** Icons programs gave their windows (_NET_WM_ICON), by app id. */
  appIcons: Record<string, string>;
  popups: Record<number, XRect>;
  /** The X cursor name. */
  cursor: string;
  moveRequest: MoveRequest | null;
}

export const useLinuxStore = create<LinuxState>()(() => ({
  status: 'stopped',
  error: null,
  entries: [],
  icons: {},
  screen: null,
  windows: {},
  windowApps: {},
  appIcons: {},
  popups: {},
  cursor: '',
  moveRequest: null,
}));

export function linuxWindow(xid: number): LinuxWindow | undefined {
  return useLinuxStore.getState().windows[xid];
}

/** The X window shown in a Nimbus window, if it shows one. */
export function xidOf(windowId: string): number | null {
  for (const window of Object.values(useLinuxStore.getState().windows)) {
    if (window.windowId === windowId) return window.info.id;
  }
  return null;
}

export function updateWindow(xid: number, patch: Partial<LinuxWindow>): void {
  useLinuxStore.setState((state) => {
    const window = state.windows[xid];
    if (!window) return state;
    return { windows: { ...state.windows, [xid]: { ...window, ...patch } } };
  });
}
