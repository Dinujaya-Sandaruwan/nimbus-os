/**
 * Work the user has to wait for: the status bar shows a spinner and the
 * label for as long as it runs, and more of it is refused until it is done.
 */
import type { Doc } from '../engine/document';
import type { StudioStore } from '../state/store';
import type { StudioEntry, StudioMenu } from './shortcuts';

/** The canvas size past which whole-image work takes a noticeable time. */
const LARGE_PIXELS = 4_000_000;

export const isLarge = (doc: Pick<Doc, 'width' | 'height'>): boolean =>
  doc.width * doc.height >= LARGE_PIXELS;

/** Resolves once what was just rendered is on screen. */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    // A hidden tab never runs animation frames.
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(timer);
        resolve();
      }),
    );
  });
}

/**
 * Runs `work` with the spinner up. Returns undefined, without running it,
 * when something else is already under way.
 */
export async function whileBusy<T>(
  store: StudioStore,
  label: string,
  work: () => T | Promise<T>,
): Promise<T | undefined> {
  if (store.getState().busy) return undefined;
  store.getState().set({ busy: label, status: label });
  try {
    await afterPaint();
    return await work();
  } finally {
    const state = store.getState();
    state.set({ busy: null, status: state.status === label ? null : state.status });
  }
}

/** Runs whole-image work: at once on a small canvas, under the spinner on a big one. */
export function runHeavy(store: StudioStore, label: string, work: () => void): void {
  if (isLarge(store.getState().doc)) void whileBusy(store, `${label}…`, work);
  else work();
}

function heavyEntry(store: StudioStore, entry: StudioEntry): StudioEntry {
  if (entry.type === 'separator' || entry.type === 'header') return entry;
  if (entry.submenu) {
    return { ...entry, submenu: entry.submenu.map((inner) => heavyEntry(store, inner)) };
  }
  const { onSelect, label } = entry;
  // A label ending in dots opens a dialog, which is quick.
  if (!onSelect || label.endsWith('…')) return entry;
  return { ...entry, onSelect: () => runHeavy(store, label, onSelect) };
}

/** A menu whose commands show the spinner when they work on a big canvas. */
export const heavyMenu = (store: StudioStore, menu: StudioMenu): StudioMenu => ({
  ...menu,
  entries: menu.entries.map((entry) => heavyEntry(store, entry)),
});
