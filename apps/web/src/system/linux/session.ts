/**
 * Linux apps at run time: starts X and nimbus-wm with the desktop (or
 * when a program first launches), and turns the X windows the window manager reports into Nimbus
 * windows at the same place on the page (see protocol.ts).
 */
import { useLayoutStore } from '@/stores/layout';
import { useSessionStore } from '@/stores/session';
import { useWindowsStore, type WindowEntry } from '@/stores/windows';
import { launched } from '@/system/launch';
import type { Bounds } from '@/shell/window/geometry';
import { machine } from '@/system/vm/machine';
import type { ProcessSession } from '@/system/vm/agent';

import { screenSizeFor, shareDisplay, startX, stopX, xLacksGl, xRunning } from './display';
import { rgbaToUrl } from './icons';
import { matchApp, windowAppIdFor, type PendingLaunch } from './matching';
import {
  encodeCommand,
  LineSplitter,
  parseEvent,
  type WmCommand,
  type WmEvent,
  type XWindowInfo,
} from './protocol';
import { linuxWindow, updateWindow, useLinuxStore } from './store';

/** Height of a Nimbus title bar (--titlebar-height in WindowChrome). */
export const TITLEBAR_HEIGHT = 38;
/** The smallest window Nimbus makes, whatever the program allows. */
const MIN_SIZE = { width: 120, height: 60 };
/** Tries to attach while the window manager is still starting. */
const ATTACH =
  'i=0; until /usr/local/bin/nimbus-wm attach; do ' +
  'i=$((i + 1)); [ "$i" -lt 40 ] || exit 1; sleep 0.25; done';
const RECONNECT_DELAY = 1000;

let link: ProcessSession | null = null;
let starting: Promise<boolean> | null = null;
/** Windows reported since the last "reset", until "synced". */
let reported: Set<number> | null = null;
/** Programs started from the Launcher whose windows have not appeared yet. */
const pending: PendingLaunch[] = [];
/** Callbacks for windows that are closing. */
const goneWaiters = new Map<number, Set<() => void>>();

export function send(command: WmCommand): void {
  link?.write(`${encodeCommand(command)}\n`);
}

/** Starts X and the window manager if needed; resolves once connected. */
export function ensureRunning(): Promise<boolean> {
  if (link && useLinuxStore.getState().status === 'running') return Promise.resolve(true);
  starting ??= start().finally(() => {
    starting = null;
  });
  return starting;
}

async function start(): Promise<boolean> {
  useLinuxStore.setState({ status: 'starting', error: null });
  const { viewport } = useLayoutStore.getState();
  const display = await machine.readDisplay().catch(() => null);
  const size = screenSizeFor(viewport.width, viewport.height, display?.memory);
  const result = await startX(useSessionStore.getState().user, size);
  if (!result.ok) {
    useLinuxStore.setState({ status: 'failed', error: result.message });
    return false;
  }
  return connect();
}

/**
 * Restarts X when it lacks the OpenGL renderer installed since it started,
 * so programs that need GL can open, as long as no Linux windows would close.
 */
export async function refreshGl(): Promise<void> {
  const { status, windows } = useLinuxStore.getState();
  if (status !== 'running' || Object.keys(windows).length) return;
  if (!(await xLacksGl().catch(() => false))) return;
  const session = link;
  link = null;
  session?.kill();
  await stopX();
  useLinuxStore.setState({ status: 'stopped' });
}

/** Attaches to a window manager left running, e.g. before the page reloaded. */
export async function resumeLinux(): Promise<void> {
  if (link || starting) return;
  if (await xRunning().catch(() => false)) await ensureRunning();
}

function connect(): Promise<boolean> {
  link?.kill();
  const session = machine.agent.spawn(ATTACH);
  link = session;
  const lines = new LineSplitter();
  return new Promise((resolve) => {
    let ready = false;
    session.onData((data) => {
      if (link !== session) return;
      for (const line of lines.push(data)) {
        const event = parseEvent(line);
        if (!event) continue;
        if (!ready && event.t === 'reset') {
          ready = true;
          useLinuxStore.setState({ status: 'running', error: null });
          void shareDisplay().catch(() => undefined);
          resolve(true);
        }
        handle(event);
      }
    });
    session.onExit(() => {
      if (link !== session) return;
      link = null;
      if (!ready) {
        useLinuxStore.setState({ status: 'failed', error: 'The window manager did not start.' });
        resolve(false);
        return;
      }
      useLinuxStore.setState({ status: 'stopped' });
      setTimeout(() => void reconnect(), RECONNECT_DELAY);
    });
  });
}

/** After losing the window manager: attach again if X still runs. */
async function reconnect(): Promise<void> {
  if (link || starting) return;
  if (await xRunning().catch(() => false)) {
    if (await ensureRunning()) return;
  }
  // X is gone, and every program with it.
  for (const xid of Object.keys(useLinuxStore.getState().windows)) drop(Number(xid));
  useLinuxStore.setState({ popups: {}, cursor: '', moveRequest: null });
}

/** Credits the next unclaimed window to an app the user just started. */
export function expectWindow(appId: string): void {
  pending.push({ appId, at: Date.now() });
}

/** Resolves once the window is gone, or with false after `timeout`. */
export function whenGone(xid: number, timeout: number): Promise<boolean> {
  if (!linuxWindow(xid)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const waiters = goneWaiters.get(xid) ?? new Set();
    goneWaiters.set(xid, waiters);
    const done = () => {
      clearTimeout(timer);
      waiters.delete(done);
      resolve(true);
    };
    const timer = setTimeout(() => {
      waiters.delete(done);
      resolve(false);
    }, timeout);
    waiters.add(done);
  });
}

function handle(event: WmEvent): void {
  switch (event.t) {
    case 'reset':
      reported = new Set();
      // Popups are reported again too.
      useLinuxStore.setState({ screen: { width: event.w, height: event.h }, popups: {} });
      break;
    case 'synced': {
      const seen = reported;
      reported = null;
      if (!seen) break;
      for (const xid of Object.keys(useLinuxStore.getState().windows)) {
        if (!seen.has(Number(xid))) drop(Number(xid));
      }
      break;
    }
    case 'screen':
      useLinuxStore.setState({ screen: { width: event.w, height: event.h } });
      break;
    case 'window': {
      const { t: _t, ...info } = event;
      reported?.add(info.id);
      if (linuxWindow(info.id)) changed(info);
      else opened(info);
      break;
    }
    case 'geom':
      moved(event.id, event, event.why === 'app');
      break;
    case 'icon':
      void iconChanged(event.id, event.w, event.h, event.rgba);
      break;
    case 'popup':
      useLinuxStore.setState((state) => ({
        popups: { ...state.popups, [event.id]: { x: event.x, y: event.y, w: event.w, h: event.h } },
      }));
      break;
    case 'gone':
      drop(event.id);
      break;
    case 'cursor':
      useLinuxStore.setState({ cursor: event.name });
      break;
    case 'request':
      requested(event);
      break;
  }
}

/** The Nimbus window bounds that show an X window's contents at its place. */
function boundsFor(info: XWindowInfo): Bounds {
  const bar = info.decorated ? TITLEBAR_HEIGHT : 0;
  return { x: info.x, y: info.y - bar, width: info.w, height: info.h + bar };
}

/** Where a new window goes when its program did not pick a place. */
function placeNew(info: XWindowInfo, bounds: Bounds): Bounds {
  if (info.x !== 0 || info.y !== 0) return bounds;
  const windows = useWindowsStore.getState().windows;
  const parentId = info.for ? linuxWindow(info.for)?.windowId : null;
  const parent = parentId ? windows[parentId]?.bounds : null;
  const { viewport } = useLayoutStore.getState();
  const area = parent ?? { x: 0, y: 0, width: viewport.width, height: viewport.height };
  return {
    ...bounds,
    x: Math.round(area.x + (area.width - bounds.width) / 2),
    y: Math.round(area.y + (area.height - bounds.height) / (parent ? 2 : 3)),
  };
}

function opened(info: XWindowInfo): void {
  const state = useLinuxStore.getState();
  const parent = info.for ? state.windows[info.for] : undefined;
  const appId = parent?.appId ?? matchApp(info, state.entries, pending, Date.now());
  // Apps are registered from the store (apps/linux), synchronously, so the
  // made-up app for an unknown program exists before its window opens.
  useLinuxStore.setState((current) => ({
    windows: { ...current.windows, [info.id]: { info, appId, windowId: null } },
    windowApps:
      appId !== windowAppIdFor(info) || current.windowApps[appId]
        ? current.windowApps
        : {
            ...current.windowApps,
            [appId]: { id: appId, name: info.class || info.instance || 'Window' },
          },
  }));

  const bar = info.decorated ? TITLEBAR_HEIGHT : 0;
  const fixed = !!info.minW && info.minW === info.maxW && !!info.minH && info.minH === info.maxH;
  const windows = useWindowsStore.getState();
  const windowId = windows.open(
    appId,
    { xid: info.id },
    {
      bounds: placeNew(info, boundsFor(info)),
      title: info.title || undefined,
      minSize: {
        width: Math.max(MIN_SIZE.width, info.minW ?? 0),
        height: Math.max(MIN_SIZE.height, (info.minH ?? 0) + bar),
      },
      resizable: !fixed,
      titlebar: info.decorated ? 'default' : 'none',
    },
  );
  updateWindow(info.id, { windowId });
  launched(appId);
  if (windowId && info.hidden) windows.minimize(windowId);
}

function changed(info: XWindowInfo): void {
  const window = linuxWindow(info.id);
  if (!window) return;
  updateWindow(info.id, { info });
  if (!window.windowId) return;
  const windows = useWindowsStore.getState();
  if (info.title) windows.setTitle(window.windowId, info.title);
  if (info.decorated !== window.info.decorated) {
    useWindowsStore.setState((state) =>
      patchEntry(state.windows, window.windowId, {
        titlebar: info.decorated ? 'default' : 'none',
      }),
    );
    moved(info.id, info, true);
  }
}

function patchEntry(
  windows: Record<string, WindowEntry>,
  id: string | null,
  patch: Partial<WindowEntry>,
): { windows: Record<string, WindowEntry> } {
  const entry = id ? windows[id] : undefined;
  return { windows: entry ? { ...windows, [entry.id]: { ...entry, ...patch } } : windows };
}

function moved(xid: number, rect: { x: number; y: number; w: number; h: number }, byApp: boolean) {
  const window = linuxWindow(xid);
  if (!window) return;
  const info = { ...window.info, x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  updateWindow(xid, { info });
  // Our own placements come back as "host" and need nothing more.
  if (!byApp || !window.windowId) return;
  const entry = useWindowsStore.getState().windows[window.windowId];
  if (!entry || entry.mode === 'fullscreen') return;
  useWindowsStore.getState().setBounds(window.windowId, boundsFor(info));
}

async function iconChanged(xid: number, width: number, height: number, rgba: string) {
  const window = linuxWindow(xid);
  if (!window || !width || !height) return;
  const url = await rgbaToUrl(width, height, rgba).catch(() => null);
  if (!url) return;
  useLinuxStore.setState((state) => {
    const old = state.appIcons[window.appId];
    if (old) URL.revokeObjectURL(old);
    return { appIcons: { ...state.appIcons, [window.appId]: url } };
  });
}

function requested(event: Extract<WmEvent, { t: 'request' }>): void {
  const windowId = linuxWindow(event.id)?.windowId;
  const windows = useWindowsStore.getState();
  const entry = windowId ? windows.windows[windowId] : undefined;
  if (!entry) return;
  const wants = (on: boolean) =>
    event.state === 'toggle' || !event.state ? true : (event.state === 'on') !== on;
  switch (event.what) {
    case 'activate':
      windows.focus(entry.id);
      break;
    case 'minimize':
      windows.minimize(entry.id);
      break;
    case 'maximize':
      if (wants(entry.mode === 'maximized')) windows.toggleMaximize(entry.id);
      break;
    case 'fullscreen':
      if (wants(entry.mode === 'fullscreen')) windows.toggleFullscreen(entry.id);
      break;
    case 'move':
      useLinuxStore.setState({
        moveRequest:
          event.edge === undefined || event.edge > 8
            ? null
            : { xid: event.id, edge: event.edge, at: Date.now() },
      });
      break;
  }
}

/** Forgets a window that went away, closing its Nimbus window. */
function drop(xid: number): void {
  const window = linuxWindow(xid);
  if (window) {
    // Removed first, so closing the Nimbus window does not ask X again.
    useLinuxStore.setState((state) => {
      const { [xid]: _gone, ...windows } = state.windows;
      return { windows };
    });
    if (window.windowId && useWindowsStore.getState().windows[window.windowId]) {
      useWindowsStore.getState().close(window.windowId);
    }
  } else if (useLinuxStore.getState().popups[xid]) {
    useLinuxStore.setState((state) => {
      const { [xid]: _gone, ...popups } = state.popups;
      return { popups };
    });
  }
  for (const done of goneWaiters.get(xid) ?? []) done();
  goneWaiters.delete(xid);
}

/** Forgets a window whose Nimbus window was closed without asking it. */
export function forget(xid: number): void {
  send({ kind: 'kill', id: xid });
  drop(xid);
}
