/** Where the listener is in Music, and what it has to tell them right now. */
import { create } from 'zustand';

import { PENDING_DELAY } from './usePending';

export type View =
  | { kind: 'driving' }
  | { kind: 'mine' }
  | { kind: 'songs' }
  | { kind: 'albums' }
  | { kind: 'album'; key: string }
  | { kind: 'artists' }
  | { kind: 'artist'; name: string }
  | { kind: 'favourites' }
  | { kind: 'recents' }
  | { kind: 'playlist'; id: string };

export type Panel = 'queue' | 'lyrics' | 'sound';

export interface Notice {
  text: string;
  /** Work is under way, so it shows a spinner. */
  busy?: boolean;
  action?: { label: string; run: () => void };
}

interface NavState {
  view: View;
  query: string;
  nowPlaying: boolean;
  /** The side panel, or null when closed. */
  panel: Panel | null;
  /** Something the listener has to act on or wait for, until it clears. */
  notice: Notice | null;
  /** A short confirmation that goes away by itself. */
  flash: Notice | null;
  /** The playlist whose name is being edited. */
  renaming: string | null;
}

export const useNavStore = create<NavState>()(() => ({
  view: { kind: 'driving' },
  query: '',
  nowPlaying: false,
  panel: null,
  notice: null,
  flash: null,
  renaming: null,
}));

export function goTo(view: View): void {
  useNavStore.setState({ view, query: '', nowPlaying: false });
}

export function setQuery(query: string): void {
  useNavStore.setState({ query });
}

export function setNowPlaying(nowPlaying: boolean): void {
  useNavStore.setState({ nowPlaying });
}

/** Opens a panel, or closes it if it's already showing. */
export function togglePanel(panel: Panel): void {
  useNavStore.setState((s) => ({ panel: s.panel === panel ? null : panel }));
}

export function setPanel(panel: Panel | null): void {
  useNavStore.setState({ panel });
}

export function setNotice(notice: Notice | null): void {
  useNavStore.setState({ notice });
}

export function setRenaming(id: string | null): void {
  useNavStore.setState({ renaming: id });
}

const FLASH_MS = 2400;
/** Long enough to read it, move to the button and press it. */
const UNDO_MS = 8000;
let flashTimer: ReturnType<typeof setTimeout> | undefined;

function show(notice: Notice, ms: number): void {
  clearTimeout(flashTimer);
  useNavStore.setState({ flash: notice });
  flashTimer = setTimeout(() => useNavStore.setState({ flash: null }), ms);
}

export function flash(text: string): void {
  show({ text }, FLASH_MS);
}

/** Says work is under way until it settles, unless it settles too soon to notice. */
export async function whileFlashing<T>(text: string, work: Promise<T>): Promise<T> {
  const timer = setTimeout(() => {
    clearTimeout(flashTimer);
    useNavStore.setState({ flash: { text, busy: true } });
  }, PENDING_DELAY);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
    if (useNavStore.getState().flash?.busy) useNavStore.setState({ flash: null });
  }
}

/** Says what just happened, with one thing to do about it for a few seconds. */
export function flashAction(text: string, label: string, run: () => void): void {
  show(
    {
      text,
      action: {
        label,
        run: () => {
          clearTimeout(flashTimer);
          useNavStore.setState({ flash: null });
          run();
        },
      },
    },
    UNDO_MS,
  );
}

/** Says what just happened, with a way to take it back for a few seconds. */
export function flashUndo(text: string, undo: () => void): void {
  flashAction(text, 'Undo', undo);
}

/** Whether a view is one of a section's pages, for marking it in the sidebar. */
export function sectionOf(view: View): View['kind'] {
  if (view.kind === 'album') return 'albums';
  if (view.kind === 'artist') return 'artists';
  return view.kind;
}
