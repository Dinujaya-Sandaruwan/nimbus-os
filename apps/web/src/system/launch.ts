/**
 * Starting and activating apps. The dock, the Launcher, Search and menus
 * all go through here so behaviour is consistent everywhere.
 */
import { create } from 'zustand';

import { getApp } from '@/apps/registry';
import type { AppLaunchArgs } from '@/apps/types';
import { useWindowsStore } from '@/stores/windows';

/** Apps currently starting, whose dock icons bounce. */
export const useLaunching = create<{ ids: string[] }>()(() => ({ ids: [] }));

const BOUNCE_MS = 900;

function markLaunching(appId: string) {
  useLaunching.setState((s) => ({ ids: [...s.ids.filter((id) => id !== appId), appId] }));
  setTimeout(() => {
    useLaunching.setState((s) => ({ ids: s.ids.filter((id) => id !== appId) }));
  }, BOUNCE_MS);
}

/** Opens a new window of an app (or focuses it for single-window apps). */
export function launchApp(appId: string, args?: AppLaunchArgs): string | null {
  if (!getApp(appId)) return null;
  const running = Object.values(useWindowsStore.getState().windows).some((w) => w.appId === appId);
  if (!running) markLaunching(appId);
  return useWindowsStore.getState().open(appId, args);
}

/**
 * What clicking an app's dock icon does: bring its windows forward,
 * restoring a minimised one if that is all there is, or launch it.
 */
export function activateApp(appId: string): void {
  const state = useWindowsStore.getState();
  const windows = state.order
    .map((id) => state.windows[id])
    .filter((w) => w?.appId === appId)
    .reverse();
  if (windows.length === 0) {
    launchApp(appId);
    return;
  }
  const visible = windows.find((w) => w && !w.minimized && w.space === state.activeSpace);
  const target = visible ?? windows.find((w) => w && !w.minimized) ?? windows[0];
  if (target) state.focus(target.id);
}
