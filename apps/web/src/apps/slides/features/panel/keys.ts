import type { KeyboardEvent } from 'react';

import {
  copySlides,
  deleteSlides,
  duplicateSlides,
  newSlide,
  pasteSlides,
  type Store,
} from '../../shared/store/ops';

/** Keys for when the slide panel or sorter has the focus. */
export function panelKeyDown(event: KeyboardEvent, store: Store): boolean {
  const state = store.getState();
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key;
  if (key === 'Delete' || key === 'Backspace') {
    deleteSlides(store);
    return true;
  }
  if (key === 'Enter') {
    newSlide(store);
    return true;
  }
  if (mod && key.toLowerCase() === 'd') {
    duplicateSlides(store);
    return true;
  }
  if (mod && key.toLowerCase() === 'c') {
    copySlides(store);
    return true;
  }
  if (mod && key.toLowerCase() === 'v') return pasteSlides(store);
  if (mod && key.toLowerCase() === 'a') {
    state.set({ slideIds: state.deck.slides.map((slide) => slide.id) });
    return true;
  }
  const delta =
    key === 'ArrowDown' || key === 'ArrowRight'
      ? 1
      : key === 'ArrowUp' || key === 'ArrowLeft'
        ? -1
        : 0;
  if (delta) {
    const at = state.deck.slides.findIndex((slide) => slide.id === state.currentId);
    const next = state.deck.slides[at + delta];
    if (next) state.setCurrent(next.id, event.shiftKey ? 'range' : undefined);
    return true;
  }
  return false;
}
