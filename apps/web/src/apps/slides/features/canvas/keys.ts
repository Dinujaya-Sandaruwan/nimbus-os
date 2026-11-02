/** The canvas's keys, when nothing's being typed. */
import type { KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

import type { SlideElement } from '../../shared/model/types';
import { isLineGeometry } from '../../shared/render/geometry';
import {
  deleteSelected,
  duplicateSelected,
  groupSelected,
  nudgeSelected,
  ungroupSelected,
  type Store,
} from '../../shared/store/ops';
import { currentSurface, selectedElements } from '../../shared/store/store';

import type { CaretTarget } from './usePointer';

function canType(element: SlideElement | undefined): boolean {
  return element?.kind === 'shape' && !isLineGeometry(element.geom.prst);
}

export function canvasKeyDown(
  event: KeyboardEvent,
  store: Store,
  caretRef: { current: CaretTarget },
): boolean {
  const state = store.getState();
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key;
  if (key === 'Escape') {
    if (state.drawing) state.set({ drawing: null });
    else if (state.crop) state.set({ crop: null });
    else if (state.selection.length) state.select([]);
    else return false;
    return true;
  }
  if (state.crop && key === 'Enter') {
    state.set({ crop: null });
    return true;
  }
  if (mod && key.toLowerCase() === 'a') {
    state.select(currentSurface(state).elements.map((element) => element.id));
    return true;
  }
  if (key === 'Tab') {
    const list = currentSurface(state).elements;
    if (!list.length) return false;
    const at = list.findIndex(
      (element) => element.id === state.selection[state.selection.length - 1],
    );
    const next = list[(at + (event.shiftKey ? -1 : 1) + list.length) % list.length];
    if (next) state.select([next.id]);
    return true;
  }
  if (!state.selection.length) return false;
  if (key === 'Delete' || key === 'Backspace') {
    deleteSelected(store);
    return true;
  }
  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const arrow = arrows[key];
  if (arrow && !mod) {
    const step = event.altKey ? 1 : 6;
    nudgeSelected(store, arrow[0] * step, arrow[1] * step);
    return true;
  }
  if (mod && key.toLowerCase() === 'd') {
    duplicateSelected(store);
    return true;
  }
  if (mod && key.toLowerCase() === 'g') {
    if (event.shiftKey) ungroupSelected(store);
    else groupSelected(store);
    return true;
  }
  const [first] = selectedElements(state);
  if (state.selection.length === 1 && first) {
    if (key === 'F2' || key === 'Enter') {
      if (first.kind === 'table') {
        caretRef.current = 'end';
        state.setEditing({ id: first.id, cell: [0, 0] });
        return true;
      }
      if (canType(first)) {
        caretRef.current = key === 'F2' ? 'end' : 'all';
        state.setEditing({ id: first.id });
        return true;
      }
    }
    // Typing with a shape selected types into it: the editor must take focus before the key lands.
    if (key.length === 1 && !mod && !event.altKey && canType(first)) {
      caretRef.current = 'end';
      flushSync(() => state.setEditing({ id: first.id }));
      return false;
    }
  }
  return false;
}
