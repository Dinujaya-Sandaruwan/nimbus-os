/** The open notes: which there are, which is in front, and each one's history. */
import type { NoteTarget } from '../../shared/types';

export type TabMode = 'read' | 'edit';

export const GRAPH = '';

export interface Tab {
  id: number;
  kind: 'note' | 'graph';
  /** The note in this tab, '' for the graph. */
  rel: string;
  mode: TabMode;
  back: string[];
  forward: string[];
  /** Where to go in the note; `nonce` makes going to the same place twice work. */
  target: (NoteTarget & { nonce: number }) | null;
}

export interface TabsState {
  tabs: Tab[];
  active: number | null;
  nextId: number;
}

export const NO_TABS: TabsState = { tabs: [], active: null, nextId: 1 };

const HISTORY_LIMIT = 50;

export const activeTab = (state: TabsState): Tab | null =>
  state.tabs.find((tab) => tab.id === state.active) ?? null;

const withTarget = (
  target: NoteTarget | undefined,
  nonce: number,
): (NoteTarget & { nonce: number }) | null =>
  target && (target.line !== undefined || target.heading || target.block)
    ? { ...target, nonce }
    : null;

function newTab(
  state: TabsState,
  kind: Tab['kind'],
  rel: string,
  target: Tab['target'],
): TabsState {
  const tab: Tab = {
    id: state.nextId,
    kind,
    rel,
    mode: 'read',
    back: [],
    forward: [],
    target,
  };
  const at = state.tabs.findIndex((other) => other.id === state.active);
  const tabs = [...state.tabs];
  tabs.splice(at === -1 ? tabs.length : at + 1, 0, tab);
  return { tabs, active: tab.id, nextId: state.nextId + 1 };
}

const replaceTab = (state: TabsState, id: number, patch: Partial<Tab>): TabsState => ({
  ...state,
  tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)),
});

export interface OpenRequest {
  newTab?: boolean;
  target?: NoteTarget;
}

/**
 * Opens a note. It's brought to the front if it's already open anywhere, as
 * two tabs editing one file is only confusing; otherwise it replaces the note
 * in front, which goes into that tab's history, unless a new tab is asked for.
 */
export function openNote(state: TabsState, rel: string, request: OpenRequest = {}): TabsState {
  const target = withTarget(request.target, state.nextId);
  const bumped = { ...state, nextId: state.nextId + 1 };
  const existing = state.tabs.find((tab) => tab.kind === 'note' && tab.rel === rel);
  if (existing) {
    return { ...replaceTab(bumped, existing.id, target ? { target } : {}), active: existing.id };
  }
  const current = activeTab(state);
  if (request.newTab || current?.kind !== 'note') return newTab(bumped, 'note', rel, target);
  return replaceTab(bumped, current.id, {
    rel,
    target,
    back: [...current.back, current.rel].slice(-HISTORY_LIMIT),
    forward: [],
  });
}

export function openGraph(state: TabsState): TabsState {
  const existing = state.tabs.find((tab) => tab.kind === 'graph');
  return existing ? { ...state, active: existing.id } : newTab(state, 'graph', GRAPH, null);
}

export function closeTab(state: TabsState, id: number): TabsState {
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at === -1) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  if (state.active !== id) return { ...state, tabs };
  const next = tabs[Math.min(at, tabs.length - 1)];
  return { ...state, tabs, active: next?.id ?? null };
}

export function activate(state: TabsState, id: number): TabsState {
  return state.tabs.some((tab) => tab.id === id) ? { ...state, active: id } : state;
}

/** Moves to the next tab along, or the one before, going round at the ends. */
export function cycleTab(state: TabsState, by: 1 | -1): TabsState {
  if (state.tabs.length < 2) return state;
  const at = state.tabs.findIndex((tab) => tab.id === state.active);
  const next = state.tabs[(at + by + state.tabs.length) % state.tabs.length];
  return next ? { ...state, active: next.id } : state;
}

export function setMode(state: TabsState, id: number, mode: TabMode): TabsState {
  return replaceTab(state, id, { mode });
}

export function goBack(state: TabsState): TabsState {
  const current = activeTab(state);
  const previous = current?.back.at(-1);
  if (!current || previous === undefined) return state;
  return replaceTab(state, current.id, {
    rel: previous,
    target: null,
    back: current.back.slice(0, -1),
    forward: [...current.forward, current.rel],
  });
}

export function goForward(state: TabsState): TabsState {
  const current = activeTab(state);
  const following = current?.forward.at(-1);
  if (!current || following === undefined) return state;
  return replaceTab(state, current.id, {
    rel: following,
    target: null,
    forward: current.forward.slice(0, -1),
    back: [...current.back, current.rel],
  });
}

const movedPath = (path: string, from: string, to: string) =>
  path === from ? to : path.startsWith(`${from}/`) ? to + path.slice(from.length) : path;

/** After a file or folder moves, keeps its tabs and history pointing at it. */
export function renamePath(state: TabsState, from: string, to: string): TabsState {
  return {
    ...state,
    tabs: state.tabs.map((tab) => ({
      ...tab,
      rel: movedPath(tab.rel, from, to),
      back: tab.back.map((path) => movedPath(path, from, to)),
      forward: tab.forward.map((path) => movedPath(path, from, to)),
    })),
  };
}

/** After a file goes away: closes tabs that hold it, and forgets it in history. */
export function removePath(state: TabsState, gone: string): TabsState {
  const isGone = (path: string) => path === gone || path.startsWith(`${gone}/`);
  let next = state;
  for (const tab of state.tabs) {
    if (tab.kind === 'note' && isGone(tab.rel)) next = closeTab(next, tab.id);
  }
  return {
    ...next,
    tabs: next.tabs.map((tab) => ({
      ...tab,
      back: tab.back.filter((path) => !isGone(path)),
      forward: tab.forward.filter((path) => !isGone(path)),
    })),
  };
}

/**
 * What gets kept between sessions: the open notes and which is in front. The
 * graph is left out, as a window that had it open last time should still come
 * back to a note or the home pane, not to a picture of the whole vault.
 */
export function toStored(state: TabsState): { tabs: { rel: string; kind: string }[]; at: number } {
  const notes = state.tabs.filter((tab) => tab.kind === 'note');
  return {
    tabs: notes.map((tab) => ({ rel: tab.rel, kind: tab.kind })),
    at: notes.findIndex((tab) => tab.id === state.active),
  };
}

export function fromStored(stored: unknown, exists: (rel: string) => boolean): TabsState {
  let state = NO_TABS;
  if (typeof stored !== 'object' || stored === null) return state;
  const { tabs, at } = stored as { tabs?: unknown; at?: unknown };
  if (!Array.isArray(tabs)) return state;
  let activeId: number | null = null;
  for (const [index, tab] of (tabs as unknown[]).entries()) {
    if (typeof tab !== 'object' || tab === null) continue;
    const { rel, kind } = tab as { rel?: unknown; kind?: unknown };
    // Earlier versions kept graph tabs, so older saved tabs can still hold one.
    if (kind === 'graph' || typeof rel !== 'string' || !exists(rel)) continue;
    state = newTab(state, 'note', rel, null);
    if (index === at) activeId = state.active;
  }
  return activeId === null ? state : { ...state, active: activeId };
}
