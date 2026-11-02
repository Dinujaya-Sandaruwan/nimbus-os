import { useEffect, type RefObject } from 'react';
import { createStore, useStore } from 'zustand';

import type { RangeRef } from '../../shared/model/address';
import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { pasteFormats } from './clip';
import { copyRanges, type Snapshot } from './snapshot';

/** The formats the Format Painter is holding, and where they came from. */
export interface Painter {
  store: SheetsStore;
  snapshot: Snapshot;
  sheetId: number;
  ranges: RangeRef[];
  /** Double-clicked on: it stays on through any number of paints, until Esc. */
  locked: boolean;
}

export const painterState = createStore<{ painter: Painter | null }>(() => ({ painter: null }));

/** The painter while it is on in `store`'s window, or null. */
export function usePainter(store: SheetsStore): Painter | null {
  const painter = useStore(painterState, (state) => state.painter);
  return painter?.store === store ? painter : null;
}

/** Turns the painter off, as Esc or clicking its button again does. */
export function stopPainter(): void {
  if (painterState.getState().painter) painterState.setState({ painter: null });
}

/** Picks the selection's formats up, for the next cells selected to take. */
export function startPainter(store: SheetsStore, locked = false): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const ranges = state.selection.ranges;
  const snapshot = copyRanges(state.engine.workbook, sheet, ranges);
  if (typeof snapshot === 'string') {
    showAlert(store, snapshot);
    return;
  }
  painterState.setState({
    painter: {
      store,
      snapshot,
      sheetId: sheet.id,
      ranges: ranges.map((range) => ({ ...range })),
      locked,
    },
  });
}

/** Paints the held formats on the selection; once only, unless the painter is locked. */
export function paintSelection(store: SheetsStore): void {
  const { painter } = painterState.getState();
  if (painter?.store !== store) return;
  pasteFormats(store, painter.snapshot);
  if (!painter.locked) stopPainter();
}

/** A paintbrush cursor, with the arrow as what a browser that won't draw it shows. */
const BRUSH_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">' +
    '<path d="M3 17c0-2 1-3 2.6-3.4l1.2-.3 2.4 2.4-.3 1.2C8.5 18 7 18.5 5.5 18.5 4 18.5 3 18 3 17z" fill="#217346" stroke="#fff"/>' +
    '<path d="M8 12l7.500-8.5c.8-.8 2-.2 1.700.9L9.800 14.200z" fill="#fff" stroke="#333"/></svg>',
)}") 3 17, copy`;

/**
 * While the painter is on: cells show the brush, a drag or click in them
 * paints when the button comes up, and Esc turns it off from wherever
 * focus has got to (the button that turned it on keeps it).
 */
export function useFormatPainter(store: SheetsStore, cells: RefObject<HTMLElement | null>): void {
  const on = usePainter(store) !== null;
  useEffect(() => {
    const element = cells.current;
    if (!on || !element) return undefined;
    element.style.setProperty('cursor', BRUSH_CURSOR);
    let pressed = false;
    const press = (event: PointerEvent) => {
      if (event.button === 0) pressed = true;
    };
    const release = () => {
      if (!pressed) return;
      pressed = false;
      paintSelection(store);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      stopPainter();
    };
    element.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release);
    window.addEventListener('keydown', key, true);
    return () => {
      element.style.removeProperty('cursor');
      element.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('keydown', key, true);
    };
  }, [on, store, cells]);
  // Closing the window ends it, so nothing holds on to the closed store.
  useEffect(
    () => () => {
      if (painterState.getState().painter?.store === store) stopPainter();
    },
    [store],
  );
}
