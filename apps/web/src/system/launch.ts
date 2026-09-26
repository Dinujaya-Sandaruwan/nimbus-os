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

/** Stops an app's icon bouncing, e.g. once its first window is open. */
export function launched(appId: string): void {
  useLaunching.setState((s) => ({ ids: s.ids.filter((id) => id !== appId) }));
}

const BOUNCE_MS = 900;
/** Programs that start elsewhere bounce until their first window opens, or this long. */
const LONG_BOUNCE_MS = 12_000;

function markLaunching(appId: string, duration = BOUNCE_MS) {
  useLaunching.setState((s) => ({ ids: [...s.ids.filter((id) => id !== appId), appId] }));
  setTimeout(() => {
    useLaunching.setState((s) => ({ ids: s.ids.filter((id) => id !== appId) }));
  }, duration);
}

/** Opens a new window of an app (or focuses it for single-window apps). */
export function launchApp(appId: string, args?: AppLaunchArgs): string | null {
  const app = getApp(appId);
  if (!app) return null;
  const running = Object.values(useWindowsStore.getState().windows).some((w) => w.appId === appId);
  if (!running) markLaunching(appId, app.launch ? LONG_BOUNCE_MS : BOUNCE_MS);
  if (app.launch) {
    // Its windows open by themselves once it is running.
    app.launch(args);
    return null;
  }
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
