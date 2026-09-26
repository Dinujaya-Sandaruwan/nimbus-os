import { create } from 'zustand';

import { getApp } from '@/apps/registry';
import type { AppLaunchArgs, AppWindowOptions } from '@/apps/types';
import {
  clampBounds,
  initialBounds,
  maximizedBounds,
  snapBounds,
  type Bounds,
  type Size,
  type SnapZone,
} from '@/shell/window/geometry';

import { dismissDialogsFor } from './dialogs';
import { dismissFileDialogFor } from './file-dialogs';
import { getWorkArea } from './layout';

/**
 * Decides whether a window may close, e.g. by asking to save changes.
 * Resolves to false to keep the window open.
 */
export type CloseGuard = () => boolean | Promise<boolean>;

const closeGuards = new Map<string, CloseGuard>();

/** Registers a window's close guard; returns a function that removes it. */
export function setCloseGuard(id: string, guard: CloseGuard): () => void {
  closeGuards.set(id, guard);
  return () => {
    if (closeGuards.get(id) === guard) closeGuards.delete(id);
  };
}

export type WindowMode = 'normal' | 'maximized' | 'fullscreen';

export interface WindowEntry {
  id: string;
  appId: string;
  title: string;
  bounds: Bounds;
  /** Bounds to go back to after leaving maximized, snapped or full screen. */
  restoreBounds: Bounds | null;
  mode: WindowMode;
  minimized: boolean;
  /** Index of the desktop (space) the window lives on. */
  space: number;
  minSize: Size;
  resizable: boolean;
  args?: AppLaunchArgs;
  /** Overrides the app's title bar style for this window. */
  titlebar?: AppWindowOptions['titlebar'];
  openedAt: number;
}

/** How to open a window, when the app's defaults do not fit. */
export interface OpenOptions {
  bounds?: Bounds;
  title?: string;
  minSize?: Size;
  resizable?: boolean;
  titlebar?: AppWindowOptions['titlebar'];
}

interface WindowsState {
  windows: Record<string, WindowEntry>;
  /** Stacking order, back to front. */
  order: string[];
  focusedId: string | null;
  activeSpace: number;
  spaceCount: number;

  open: (appId: string, args?: AppLaunchArgs, options?: OpenOptions) => string | null;
  /** Closes a window immediately, without asking its app. */
  close: (id: string) => void;
  closeApp: (appId: string) => void;
  /** Closes a window if its app agrees (for example after saving). */
  requestClose: (id: string) => Promise<boolean>;
  requestCloseApp: (appId: string) => Promise<boolean>;
  /** Asks every window to close, stopping at the first that refuses. */
  requestCloseAll: () => Promise<boolean>;
  focus: (id: string) => void;
  minimize: (id: string) => void;
  restore: (id: string) => void;
  setBounds: (id: string, bounds: Bounds) => void;
  toggleMaximize: (id: string) => void;
  snap: (id: string, zone: Exclude<SnapZone, null>) => void;
  toggleFullscreen: (id: string) => void;
  setTitle: (id: string, title: string) => void;
  moveToSpace: (id: string, space: number) => void;
  setActiveSpace: (space: number) => void;
  addSpace: () => void;
  removeSpace: (space: number) => void;
}

let nextId = 1;

/** Front-most visible window on the active space, if any. */
function topWindow(state: Pick<WindowsState, 'windows' | 'order' | 'activeSpace'>) {
  for (let i = state.order.length - 1; i >= 0; i--) {
    const id = state.order[i];
    const entry = id ? state.windows[id] : undefined;
    if (entry && !entry.minimized && entry.space === state.activeSpace) return entry.id;
  }
  return null;
}

function raise(order: string[], id: string): string[] {
  return [...order.filter((other) => other !== id), id];
}

export const useWindowsStore = create<WindowsState>()((set, get) => {
  const update = (id: string, patch: Partial<WindowEntry>) => {
    set((state) => {
      const entry = state.windows[id];
      if (!entry) return state;
      return { windows: { ...state.windows, [id]: { ...entry, ...patch } } };
    });
  };

  return {
    windows: {},
    order: [],
    focusedId: null,
    activeSpace: 0,
    spaceCount: 1,

    open(appId, args, options = {}) {
      const app = getApp(appId);
      if (!app) return null;
      const state = get();

      if (app.single) {
        const existing = Object.values(state.windows).find((w) => w.appId === appId);
        if (existing) {
          // New arguments (e.g. which Settings pane to show) reach the window.
          if (args) update(existing.id, { args });
          get().restore(existing.id);
          return existing.id;
        }
      }

      const id = `w${nextId++}`;
      const minSize = options.minSize ?? {
        width: app.window.minWidth ?? 280,
        height: app.window.minHeight ?? 180,
      };
      const onSpace = Object.values(state.windows).filter((w) => w.space === state.activeSpace);
      const entry: WindowEntry = {
        id,
        appId,
        title: options.title ?? app.name,
        bounds: options.bounds
          ? clampBounds(options.bounds, getWorkArea())
          : initialBounds(app.window, getWorkArea(), minSize, onSpace.length),
        restoreBounds: null,
        mode: 'normal',
        minimized: false,
        space: state.activeSpace,
        minSize,
        resizable: options.resizable ?? app.window.resizable ?? true,
        args,
        titlebar: options.titlebar,
        openedAt: Date.now(),
      };
      set({
        windows: { ...state.windows, [id]: entry },
        order: [...state.order, id],
        focusedId: id,
      });
      return id;
    },

    close(id) {
      closeGuards.delete(id);
      dismissDialogsFor(id);
      dismissFileDialogFor(id);
      set((state) => {
        const { [id]: _removed, ...windows } = state.windows;
        const order = state.order.filter((other) => other !== id);
        const next = { windows, order, activeSpace: state.activeSpace };
        return { windows, order, focusedId: topWindow(next) };
      });
    },

    closeApp(appId) {
      for (const entry of Object.values(get().windows)) {
        if (entry.appId === appId) get().close(entry.id);
      }
    },

    async requestClose(id) {
      const guard = closeGuards.get(id);
      if (guard) {
        // Show the window whose app is about to ask something.
        get().focus(id);
        if (!(await guard())) return false;
      }
      get().close(id);
      return true;
    },

    async requestCloseApp(appId) {
      const ids = [...get().order].reverse().filter((id) => get().windows[id]?.appId === appId);
      for (const id of ids) {
        if (!(await get().requestClose(id))) return false;
      }
      return true;
    },

    async requestCloseAll() {
      for (const id of [...get().order].reverse()) {
        if (!(await get().requestClose(id))) return false;
      }
      return true;
    },

    focus(id) {
      const state = get();
      const entry = state.windows[id];
      if (!entry) return;
      if (state.focusedId === id && state.order.at(-1) === id && !entry.minimized) return;
      set({
        order: raise(state.order, id),
        focusedId: id,
        activeSpace: entry.space,
        windows: entry.minimized
          ? { ...state.windows, [id]: { ...entry, minimized: false } }
          : state.windows,
      });
    },

    minimize(id) {
      update(id, { minimized: true });
      set((state) => ({ focusedId: topWindow(state) }));
    },

    restore(id) {
      get().focus(id);
    },

    setBounds(id, bounds) {
      const entry = get().windows[id];
      if (!entry) return;
      update(id, {
        bounds: clampBounds(bounds, getWorkArea()),
        mode: entry.mode === 'fullscreen' ? 'fullscreen' : 'normal',
        restoreBounds: entry.mode === 'normal' ? entry.restoreBounds : null,
      });
    },

    toggleMaximize(id) {
      const entry = get().windows[id];
      if (!entry?.resizable) return;
      if (entry.mode === 'maximized') {
        update(id, {
          mode: 'normal',
          bounds: entry.restoreBounds ?? entry.bounds,
          restoreBounds: null,
        });
      } else {
        update(id, {
          mode: 'maximized',
          restoreBounds: entry.mode === 'normal' ? entry.bounds : entry.restoreBounds,
          bounds: maximizedBounds(getWorkArea()),
        });
      }
      get().focus(id);
    },

    snap(id, zone) {
      const entry = get().windows[id];
      if (!entry?.resizable) return;
      update(id, {
        mode: zone === 'top' ? 'maximized' : 'normal',
        restoreBounds: entry.restoreBounds ?? entry.bounds,
        bounds: snapBounds(zone, getWorkArea()),
      });
    },

    toggleFullscreen(id) {
      const entry = get().windows[id];
      if (!entry?.resizable) return;
      if (entry.mode === 'fullscreen') {
        update(id, {
          mode: 'normal',
          bounds: entry.restoreBounds ?? entry.bounds,
          restoreBounds: null,
        });
      } else {
        update(id, {
          mode: 'fullscreen',
          restoreBounds: entry.mode === 'normal' ? entry.bounds : entry.restoreBounds,
        });
      }
      get().focus(id);
    },

    setTitle(id, title) {
      if (get().windows[id]?.title !== title) update(id, { title });
    },

    moveToSpace(id, space) {
      update(id, { space });
      set((state) => ({ focusedId: topWindow(state) }));
    },

    setActiveSpace(space) {
      set((state) => {
        const activeSpace = Math.max(0, Math.min(space, state.spaceCount - 1));
        return { activeSpace, focusedId: topWindow({ ...state, activeSpace }) };
      });
    },

    addSpace() {
      set((state) => ({ spaceCount: Math.min(state.spaceCount + 1, 9) }));
    },

    removeSpace(space) {
      set((state) => {
        if (state.spaceCount <= 1) return state;
        // Windows on the removed desktop move to the previous one.
        const target = Math.max(0, space - 1);
        const windows = Object.fromEntries(
          Object.entries(state.windows).map(([id, w]) => [
            id,
            w.space === space
              ? { ...w, space: target }
              : w.space > space
                ? { ...w, space: w.space - 1 }
                : w,
          ]),
        );
        const spaceCount = state.spaceCount - 1;
        const activeSpace = Math.min(
          state.activeSpace > space ? state.activeSpace - 1 : state.activeSpace,
          spaceCount - 1,
        );
        return {
          windows,
          spaceCount,
          activeSpace,
          focusedId: topWindow({ ...state, windows, activeSpace }),
        };
      });
    },
  };
});

/** Ids of apps with at least one open window. */
export function runningAppIds(windows: Record<string, WindowEntry>): string[] {
  return [...new Set(Object.values(windows).map((w) => w.appId))];
}
