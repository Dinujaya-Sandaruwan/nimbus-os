/**
 * Listens for system keyboard shortcuts while the desktop is shown and
 * dispatches them. Bindings come from DEFAULT_SHORTCUTS, overridden by the
 * user's choices in settings.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

import { useOverview } from '@/shell/overview/overview-store';
import { usePanels } from '@/shell/panels';
import { useSessionStore } from '@/stores/session';
import { useSettingsStore } from '@/stores/settings';
import { useWindowsStore } from '@/stores/windows';

import { launchApp } from './launch';
import { lockScreen } from './power';
import { DEFAULT_SHORTCUTS, eventToKeys, normalizeKeys, type ShortcutAction } from './shortcuts';

/** Briefly shows which desktop is active after switching with the keyboard. */
export const useSpaceHud = create<{ visible: boolean }>()(() => ({ visible: false }));

const HUD_MS = 900;
let hudTimer: ReturnType<typeof setTimeout> | undefined;

function flashSpaceHud() {
  clearTimeout(hudTimer);
  useSpaceHud.setState({ visible: true });
  hudTimer = setTimeout(() => useSpaceHud.setState({ visible: false }), HUD_MS);
}

/** Set while Settings records a new binding, so keys are not acted on. */
let suspended = false;

export function suspendShortcuts(value: boolean): void {
  suspended = value;
}

export function bindingFor(action: ShortcutAction): string {
  const custom = useSettingsStore.getState().shortcuts[action];
  return normalizeKeys(custom ?? DEFAULT_SHORTCUTS[action].keys);
}

function actionFor(keys: string): ShortcutAction | null {
  for (const action of Object.keys(DEFAULT_SHORTCUTS) as ShortcutAction[]) {
    if (bindingFor(action) === keys) return action;
  }
  return null;
}

function switchSpace(delta: number) {
  const windows = useWindowsStore.getState();
  const target = windows.activeSpace + delta;
  if (target < 0 || target >= windows.spaceCount) return;
  windows.setActiveSpace(target);
  flashSpaceHud();
}

/** Cycles focus through the windows of the active desktop. */
function nextWindow() {
  const state = useWindowsStore.getState();
  const visible = state.order.filter((id) => {
    const w = state.windows[id];
    return w && !w.minimized && w.space === state.activeSpace;
  });
  const bottom = visible[0];
  if (visible.length > 1 && bottom) state.focus(bottom);
}

function showDesktop() {
  const state = useWindowsStore.getState();
  const onSpace = Object.values(state.windows).filter((w) => w.space === state.activeSpace);
  const anyVisible = onSpace.some((w) => !w.minimized);
  for (const w of onSpace) {
    if (anyVisible) state.minimize(w.id);
    else state.restore(w.id);
  }
}

export function runShortcut(action: ShortcutAction): void {
  const windows = useWindowsStore.getState();
  const focused = windows.focusedId ? windows.windows[windows.focusedId] : undefined;
  switch (action) {
    case 'search':
      usePanels.getState().toggle('search');
      break;
    case 'launcher':
      usePanels.getState().toggle('launcher');
      break;
    case 'overview':
      useOverview.getState().toggle();
      break;
    case 'newWindow':
      if (focused) launchApp(focused.appId);
      break;
    case 'closeWindow':
      if (focused) void windows.requestClose(focused.id);
      break;
    case 'quitApp':
      if (focused) void windows.requestCloseApp(focused.appId);
      break;
    case 'minimize':
      if (focused) windows.minimize(focused.id);
      break;
    case 'toggleMaximize':
      if (focused) windows.toggleMaximize(focused.id);
      break;
    case 'toggleFullscreen':
      if (focused) windows.toggleFullscreen(focused.id);
      break;
    case 'nextWindow':
      nextWindow();
      break;
    case 'spaceLeft':
      switchSpace(-1);
      break;
    case 'spaceRight':
      switchSpace(1);
      break;
    case 'lockScreen':
      lockScreen();
      break;
    case 'showDesktop':
      showDesktop();
      break;
    case 'terminal':
      launchApp('terminal');
      break;
    case 'settings':
      launchApp('settings');
      break;
  }
}

/** Installs the global shortcut listener while the desktop is active. */
export function useGlobalShortcuts(): void {
  const active = useSessionStore((s) => s.phase === 'desktop');

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (suspended || event.defaultPrevented || event.repeat) return;
      const keys = eventToKeys(event);
      if (!keys) return;
      if (keys === 'F3') {
        event.preventDefault();
        runShortcut('overview');
        return;
      }
      if (keys === 'F4') {
        event.preventDefault();
        runShortcut('launcher');
        return;
      }
      const action = actionFor(keys);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      runShortcut(action);
    };
    // Capture phase, so apps such as the terminal do not swallow them first.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [active]);
}
