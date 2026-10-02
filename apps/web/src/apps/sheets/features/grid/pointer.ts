import type { PointerEvent as ReactPointerEvent } from 'react';

import { sheetAxes } from '../../shared/layout/axes';
import { MAX_COLS, MAX_ROWS, type CellRef, type RangeRef } from '../../shared/model/address';
import { mergeAt } from '../../shared/model/sheet';
import { selectCell } from '../../shared/store/navigate';
import {
  addSelectionRange,
  extendSelection,
  isSelected,
  type Selection,
} from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { cellAtPoint, panesOf } from './panes';
import { clampScroll } from './scrolling';

/** A drag a feature takes over from a press on the cells, as Point mode does. */
export interface CellDrag {
  move: (cell: CellRef) => void;
  end?: () => void;
}

/**
 * Called when the cells are pressed, before the grid selects: return a
 * drag to take the gesture over, or null to let the grid select.
 */
export type CellPointerDown = (
  cell: CellRef,
  event: ReactPointerEvent<HTMLDivElement>,
) => CellDrag | null;

const AUTO_SCROLL_MS = 50;

/** The cell under a point of the cell area, in the store's current panes. */
export function cellAt(store: SheetsStore, x: number, y: number): CellRef | null {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const panes = panesOf(sheet, axes, state.scroll, state.viewport.width, state.viewport.height);
  const hit = cellAtPoint(panes, axes, x, y);
  return hit ? { row: hit.row, col: hit.col } : null;
}

/**
 * Follows the pointer until it's let go, calling `at` with where it is in
 * the cell area, kept inside it; while it's outside, the sheet scrolls
 * that way, faster the further out it is, as Excel's drag-select does.
 */
function follow(
  store: SheetsStore,
  area: HTMLElement,
  event: ReactPointerEvent,
  axis: 'both' | 'x' | 'y',
  at: (x: number, y: number) => void,
  done?: () => void,
) {
  let clientX = event.clientX;
  let clientY = event.clientY;
  let timer: ReturnType<typeof setInterval> | null = null;

  const update = () => {
    const state = store.getState();
    const box = area.getBoundingClientRect();
    const { width, height } = state.viewport;
    const x = clientX - box.left;
    const y = clientY - box.top;
    const outX = axis === 'y' ? 0 : x < 0 ? x : x >= width ? x - width + 1 : 0;
    const outY = axis === 'x' ? 0 : y < 0 ? y : y >= height ? y - height + 1 : 0;
    if (outX || outY) {
      const sheet = activeSheetOf(state);
      const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
      const speed = (out: number) => Math.sign(out) * Math.min(400, 8 + Math.abs(out) * 2);
      const next = clampScroll(
        sheet,
        axes,
        state.viewport,
        state.scroll.x + (outX ? speed(outX) : 0),
        state.scroll.y + (outY ? speed(outY) : 0),
      );
      state.scrollTo(next.x, next.y);
    }
    at(Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y)));
    if ((outX || outY) && !timer) timer = setInterval(update, AUTO_SCROLL_MS);
    if (!outX && !outY && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  const move = (moved: PointerEvent) => {
    clientX = moved.clientX;
    clientY = moved.clientY;
    update();
  };
  const up = () => {
    if (timer) clearInterval(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    done?.();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

/** Where a press landed in the cell area. */
function pointIn(area: HTMLElement, event: ReactPointerEvent): { x: number; y: number } {
  const box = area.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

const isMod = (event: ReactPointerEvent) => event.ctrlKey || event.metaKey;

/**
 * A press on the cells: selects the cell (Shift extends to it, Ctrl adds
 * it) and dragging grows the range, unless `takeOver` claims the gesture.
 * A right-click selects the cell only when it isn't selected already, so
 * a menu can act on the selection.
 */
export function pressCells(
  store: SheetsStore,
  area: HTMLElement,
  event: ReactPointerEvent<HTMLDivElement>,
  takeOver?: CellPointerDown,
): void {
  const point = pointIn(area, event);
  const cell = cellAt(store, point.x, point.y);
  if (!cell) return;
  const custom = takeOver?.(cell, event);
  if (custom) {
    event.preventDefault();
    // The store's focus, which while editing is the editor's, so typing carries on.
    store.getState().focus();
    follow(
      store,
      area,
      event,
      'both',
      (x, y) => {
        const at = cellAt(store, x, y);
        if (at) custom.move(at);
      },
      custom.end,
    );
    return;
  }
  if (event.defaultPrevented) return;
  const state = store.getState();
  if (event.button === 2) {
    if (!isSelected(state.selection, cell.row, cell.col)) selectCell(store, cell);
    return;
  }
  if (event.button !== 0) return;
  event.preventDefault();
  area.focus({ preventScroll: true });
  const sheet = activeSheetOf(state);
  if (isMod(event) && !event.shiftKey) {
    const area0 = mergeAt(sheet, cell.row, cell.col) ?? {
      top: cell.row,
      left: cell.col,
      bottom: cell.row,
      right: cell.col,
    };
    state.select(addSelectionRange(state.selection, area0, { row: area0.top, col: area0.left }));
  } else selectCell(store, cell, event.shiftKey);

  let last = cell;
  follow(store, area, event, 'both', (x, y) => {
    const at = cellAt(store, x, y);
    if (!at || (at.row === last.row && at.col === last.col)) return;
    last = at;
    const current = store.getState();
    current.select(extendSelection(current.selection, at, activeSheetOf(current).merges), {
      reveal: false,
    });
  });
}

/** Whole rows or columns from `from` to `to`. */
function lines(kind: 'rows' | 'cols', from: number, to: number): RangeRef {
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  return kind === 'cols'
    ? { top: 0, bottom: MAX_ROWS - 1, left: low, right: high }
    : { top: low, bottom: high, left: 0, right: MAX_COLS - 1 };
}

/**
 * A press on the column letters or row numbers: selects whole columns or
 * rows, Shift extending from the anchor and Ctrl adding more, and dragging
 * along the headers grows the run.
 */
export function pressHeaders(
  store: SheetsStore,
  area: HTMLElement,
  event: ReactPointerEvent<HTMLDivElement>,
  kind: 'rows' | 'cols',
): void {
  if (event.defaultPrevented) return;
  const point = pointIn(area, event);
  const hit = cellAt(store, kind === 'cols' ? point.x : 0, kind === 'rows' ? point.y : 0);
  if (!hit) return;
  const index = kind === 'cols' ? hit.col : hit.row;
  const state = store.getState();
  const selected = state.selection.ranges.some((range) =>
    kind === 'cols'
      ? range.top === 0 &&
        range.bottom === MAX_ROWS - 1 &&
        index >= range.left &&
        index <= range.right
      : range.left === 0 &&
        range.right === MAX_COLS - 1 &&
        index >= range.top &&
        index <= range.bottom,
  );
  if (event.button === 2) {
    if (!selected) state.select(single(kind, index, hit), { reveal: false });
    return;
  }
  if (event.button !== 0) return;
  event.preventDefault();
  area.focus({ preventScroll: true });

  let anchor: number;
  if (event.shiftKey) {
    anchor = kind === 'cols' ? state.selection.anchor.col : state.selection.anchor.row;
  } else {
    anchor = index;
    const active = kind === 'cols' ? { row: hit.row, col: index } : { row: index, col: hit.col };
    state.select(
      isMod(event)
        ? addSelectionRange(state.selection, lines(kind, index, index), active)
        : single(kind, index, hit),
      { reveal: false },
    );
  }
  const grow = (to: number) => {
    const current = store.getState().selection;
    const ranges = current.ranges.slice();
    ranges[current.activeRange] = lines(kind, anchor, to);
    store.getState().select({ ...current, ranges }, { reveal: false });
  };
  grow(index);
  let last = index;
  follow(store, area, event, kind === 'cols' ? 'x' : 'y', (x, y) => {
    const at = cellAt(store, kind === 'cols' ? x : 0, kind === 'rows' ? y : 0);
    const to = at ? (kind === 'cols' ? at.col : at.row) : last;
    if (to === last) return;
    last = to;
    grow(to);
  });
}

/** One whole row or column, its first cell showing active. */
function single(kind: 'rows' | 'cols', index: number, hit: CellRef): Selection {
  const active = kind === 'cols' ? { row: hit.row, col: index } : { row: index, col: hit.col };
  return { ranges: [lines(kind, index, index)], active, activeRange: 0, anchor: active };
}

/** The corner button: selects the whole sheet. */
export function pressCorner(store: SheetsStore, area: HTMLElement): void {
  const state = store.getState();
  const active = state.selection.active;
  state.select(
    {
      ranges: [{ top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 }],
      active,
      activeRange: 0,
      anchor: { row: 0, col: 0 },
    },
    { reveal: false },
  );
  area.focus({ preventScroll: true });
}
