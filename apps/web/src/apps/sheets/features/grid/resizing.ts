import type { PointerEvent as ReactPointerEvent } from 'react';

import { sheetAxes } from '../../shared/layout/axes';
import { pxToChars, pxToPoints } from '../../shared/model/sheet';
import { isWholeColumns, isWholeRows } from '../../shared/store/selection';
import {
  autoFit,
  resizeLines,
  selectedSpans,
  type LineAxis,
  type Span,
} from '../../shared/store/sizing';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { panesOf } from './panes';

/** How close to a boundary, in pixels, the pointer grabs it. */
const GRIP = 4;

/** A boundary being dragged: whose, where it started and where it is now. */
export interface ResizeDrag {
  axis: LineAxis;
  index: number;
  /** Where the line starts, in the header strip's pixels. */
  start: number;
  /** Its size at 100% as the drag goes. */
  size: number;
  /** Where the pointer is along the strip, for the tip. */
  pointer: number;
}

/**
 * The row or column whose far boundary is at `pos` along a header strip,
 * or null. Just before a boundary grabs the line before it; just after
 * grabs the one before it too, even hidden, so dragging that one out shows
 * it again, as Excel does.
 */
export function boundaryAt(
  store: SheetsStore,
  axis: LineAxis,
  pos: number,
): { index: number; start: number } | null {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const line = axis === 'cols' ? axes.cols : axes.rows;
  const panes = panesOf(sheet, axes, state.scroll, state.viewport.width, state.viewport.height);
  const pane = panes.find((each) =>
    axis === 'cols'
      ? each.top === 0 && pos >= each.left && pos < each.left + each.width
      : each.left === 0 && pos >= each.top && pos < each.top + each.height,
  );
  if (!pane) return null;
  const origin = axis === 'cols' ? pane.originX - pane.left : pane.originY - pane.top;
  const [min, max] = axis === 'cols' ? [pane.colMin, pane.colMax] : [pane.rowMin, pane.rowMax];
  const at = Math.max(min, Math.min(max, line.indexAt(pos + origin)));
  const start = line.offset(at) - origin;
  const end = line.end(at) - origin;
  if (end - pos <= GRIP) return { index: at, start };
  if (pos - start <= GRIP && at > min)
    return { index: at - 1, start: line.offset(at - 1) - origin };
  return null;
}

/**
 * The lines a dragged or double-clicked boundary sizes: every selected
 * whole row or column when it's one of them, else only its own.
 */
export function resizeTargets(store: SheetsStore, axis: LineAxis, index: number): Span[] {
  const { selection } = store.getState();
  const whole = selection.ranges.filter(axis === 'cols' ? isWholeColumns : isWholeRows);
  const spans = selectedSpans({ ...selection, ranges: whole }, axis);
  return spans.some(([first, last]) => index >= first && index <= last) ? spans : [[index, index]];
}

/** Where a pointer event is along a header strip. */
export const alongStrip = (
  event: { clientX: number; clientY: number },
  strip: Element,
  axis: LineAxis,
) => {
  const box = strip.getBoundingClientRect();
  return axis === 'cols' ? event.clientX - box.left : event.clientY - box.top;
};

/**
 * Drags a boundary until the pointer is let go, calling `show` as it
 * moves, then sizes the lines, hiding them when dragged shut.
 */
export function dragBoundary(
  store: SheetsStore,
  axis: LineAxis,
  hit: { index: number; start: number },
  event: ReactPointerEvent<HTMLElement>,
  show: (drag: ResizeDrag | null) => void,
): void {
  const strip = event.currentTarget;
  const scale = activeSheetOf(store.getState()).zoom / 100;
  const at = (moved: { clientX: number; clientY: number }): ResizeDrag => {
    const pointer = alongStrip(moved, strip, axis);
    const size = Math.max(0, Math.round((pointer - hit.start) / scale));
    return { axis, index: hit.index, start: hit.start, size, pointer };
  };
  let drag = at(event);
  const before = drag.size;
  show(drag);
  const move = (moved: PointerEvent) => {
    drag = at(moved);
    show(drag);
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    show(null);
    if (drag.size !== before)
      resizeLines(store, axis, resizeTargets(store, axis, hit.index), drag.size);
    store.getState().focus();
  };
  const cancel = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    show(null);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}

/** Double-clicking a boundary: AutoFit for its line, or every selected one with it. */
export function fitBoundary(store: SheetsStore, axis: LineAxis, index: number): void {
  autoFit(store, axis, resizeTargets(store, axis, index));
}

/** What the tip says while dragging, in Excel's units and in pixels. */
export function resizeTip(drag: ResizeDrag): string {
  return drag.axis === 'cols'
    ? `Width: ${pxToChars(drag.size).toFixed(2)} (${String(drag.size)} pixels)`
    : `Height: ${pxToPoints(drag.size).toFixed(2)} (${String(drag.size)} pixels)`;
}
