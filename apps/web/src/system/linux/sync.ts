/**
 * Keeps X in step with the Nimbus windows showing Linux windows: stacking,
 * keyboard focus, and which windows are mapped (minimised windows and those
 * on other desktops are hidden, so they neither draw nor take input).
 */
import { useWindowsStore, type WindowEntry } from '@/stores/windows';

import { forget, send } from './session';
import { useLinuxStore } from './store';

/** Hiding waits for the minimise animation, which shows the window's picture. */
const HIDE_DELAY = 700;

function visible(entry: WindowEntry, activeSpace: number): boolean {
  return !entry.minimized && entry.space === activeSpace;
}

let started = false;

export function startSync(): void {
  if (started) return;
  started = true;

  let stack = '';
  let focus = -1;
  const shown = new Map<number, boolean>();
  const hideTimers = new Map<number, ReturnType<typeof setTimeout>>();
  let known = new Map<string, number>();

  const setShown = (xid: number, show: boolean) => {
    const timer = hideTimers.get(xid);
    if (show) {
      if (timer) hideTimers.delete(xid);
      clearTimeout(timer);
      if (shown.get(xid) !== true) send({ kind: 'show', id: xid });
      shown.set(xid, true);
    } else if (shown.get(xid) !== false && !timer) {
      hideTimers.set(
        xid,
        setTimeout(() => {
          hideTimers.delete(xid);
          shown.set(xid, false);
          send({ kind: 'hide', id: xid });
        }, HIDE_DELAY),
      );
    }
  };

  const update = () => {
    const { windows, order, focusedId, activeSpace } = useWindowsStore.getState();
    const linux = useLinuxStore.getState().windows;
    if (useLinuxStore.getState().status !== 'running') return;

    const byWindow = new Map<string, number>();
    for (const window of Object.values(linux)) {
      if (window.windowId) byWindow.set(window.windowId, window.info.id);
    }

    // Closed without asking the program (see LinuxApp's close guard).
    for (const [windowId, xid] of known) {
      if (!windows[windowId] && linux[xid]?.windowId === windowId) forget(xid);
    }
    for (const xid of shown.keys()) {
      if (!linux[xid]) {
        shown.delete(xid);
        clearTimeout(hideTimers.get(xid));
        hideTimers.delete(xid);
      }
    }
    known = byWindow;

    const ids = [...order]
      .reverse()
      .map((id) => byWindow.get(id))
      .filter((xid): xid is number => xid !== undefined);
    const nextStack = ids.join(' ');
    if (ids.length && nextStack !== stack) send({ kind: 'stack', ids });
    stack = nextStack;

    const nextFocus = (focusedId ? byWindow.get(focusedId) : undefined) ?? 0;
    if (nextFocus !== focus) send({ kind: 'focus', id: nextFocus });
    focus = nextFocus;

    for (const [windowId, xid] of byWindow) {
      const entry = windows[windowId];
      if (entry) setShown(xid, visible(entry, activeSpace));
    }
  };

  useWindowsStore.subscribe(update);
  useLinuxStore.subscribe((state, previous) => {
    if (state.status !== previous.status && state.status === 'running') {
      // A new connection: the window manager's idea of everything is unknown.
      stack = '';
      focus = -1;
      shown.clear();
    }
    if (state.windows !== previous.windows || state.status !== previous.status) update();
  });
}
