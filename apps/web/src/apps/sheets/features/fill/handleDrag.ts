import { useSyncExternalStore } from 'react';

import type { CellRef } from '../../shared/model/address';
import type { SheetsStore } from '../../shared/store/store';

import { dropHandle } from './handle';

/** Marks the fill handle's hit area, so a press on the cells can tell it was on the handle. */
export const HANDLE_ATTRIBUTE = 'data-fill-handle';

/** Where a drag of the fill handle is, while one is under way. */
interface Dragging {
  to: CellRef;
}

/** Each workbook window's drag, so the overlay in every pane can draw it. */
const drags = new WeakMap<SheetsStore, Dragging | null>();
const listeners = new WeakMap<SheetsStore, Set<() => void>>();

function setDrag(store: SheetsStore, drag: Dragging | null) {
  drags.set(store, drag);
  listeners.get(store)?.forEach((listener) => listener());
}

/** The fill handle's drag in a workbook window, or null. */
export function useHandleDrag(store: SheetsStore): Dragging | null {
  return useSyncExternalStore(
    (listener) => {
      let set = listeners.get(store);
      if (!set) listeners.set(store, (set = new Set()));
      set.add(listener);
      return () => set.delete(listener);
    },
    () => drags.get(store) ?? null,
  );
}

/**
 * A press on the cells that landed on the fill handle: takes the
 * gesture over, following the pointer and filling where it's let go.
 * Null for any other press, so the grid selects as usual.
 */
export function fillHandleDown(
  store: SheetsStore,
  cell: CellRef,
  event: { button: number; ctrlKey: boolean; metaKey: boolean; target: EventTarget | null },
): { move: (to: CellRef) => void; end: () => void } | null {
  const target = event.target;
  if (event.button !== 0 || !(target instanceof Element)) return null;
  if (!target.closest(`[${HANDLE_ATTRIBUTE}]`) || store.getState().edit) return null;
  let ctrl = event.ctrlKey || event.metaKey;
  const key = (keyEvent: KeyboardEvent) => {
    ctrl = keyEvent.ctrlKey || keyEvent.metaKey;
  };
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  // The handle straddles cells: a press and let-go without reaching
  // another cell than the one pressed leaves the range as it was.
  let moved = false;
  return {
    move: (to) => {
      moved ||= to.row !== cell.row || to.col !== cell.col;
      if (moved) setDrag(store, { to });
    },
    end: () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      const to = drags.get(store)?.to;
      setDrag(store, null);
      if (to) dropHandle(store, to, ctrl);
    },
  };
}
