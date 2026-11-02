import {
  columnLeft,
  rowTop,
  type AnchorPoint,
  type DrawingAnchor,
  type PixelRect,
} from '../model/anchor';

import type { PaneGeometry } from './contracts';

/** Objects floating over the cells of a pane: where they show, and moving and sizing them. */

/** Which of the eight handles: the edges it moves. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN_SIZE = 20;
/** Pixels the pointer travels before a press becomes a drag. */
export const SLOP = 3;

/**
 * The box a drag from `start` by (dx, dy) gives: moved, or sized from
 * `handle`, keeping the proportions when `keepRatio` (Shift), never smaller
 * than MIN_SIZE.
 */
export function dragRect(
  start: PixelRect,
  handle: Handle | 'move',
  dx: number,
  dy: number,
  keepRatio = false,
): PixelRect {
  if (handle === 'move') return { ...start, x: start.x + dx, y: start.y + dy };
  let { x, y, width, height } = start;
  if (handle.includes('e')) width = start.width + dx;
  if (handle.includes('w')) width = start.width - dx;
  if (handle.includes('s')) height = start.height + dy;
  if (handle.includes('n')) height = start.height - dy;
  if (keepRatio && handle.length === 2) {
    const ratio = start.width / start.height;
    if (width / ratio > height) height = width / ratio;
    else width = height * ratio;
  }
  width = Math.max(MIN_SIZE, width);
  height = Math.max(MIN_SIZE, height);
  if (handle.includes('w')) x = start.x + start.width - width;
  if (handle.includes('n')) y = start.y + start.height - height;
  return { x, y, width, height };
}

/** Where an anchor corner falls in a pane: its cell's corner plus the offset, at the zoom. */
function panePoint(pane: PaneGeometry, point: AnchorPoint): { x: number; y: number } {
  const cell = pane.rect({ top: point.row, left: point.col, bottom: point.row, right: point.col });
  return {
    x: cell.left + Math.min(point.colOffset * pane.scale, cell.width),
    y: cell.top + Math.min(point.rowOffset * pane.scale, cell.height),
  };
}

/** An object's box in the pane's pixels. */
export function paneRect(pane: PaneGeometry, anchor: DrawingAnchor): PixelRect {
  const from = panePoint(pane, anchor.from);
  const to = panePoint(pane, anchor.to);
  return {
    x: from.x,
    y: from.y,
    width: Math.max(0, to.x - from.x),
    height: Math.max(0, to.y - from.y),
  };
}

/** A box in the pane's pixels as sheet pixels, which is what anchors are made from. */
export function sheetRect(pane: PaneGeometry, rect: PixelRect): PixelRect {
  const { sheet, scale } = pane;
  const col = pane.cols.first;
  const row = pane.rows.first;
  return {
    x: columnLeft(sheet, col) + (rect.x - pane.x(col)) / scale,
    y: rowTop(sheet, row) + (rect.y - pane.y(row)) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** Whether a box in the pane's pixels shows in it at all. */
export function inPane(pane: PaneGeometry, rect: PixelRect): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  return !(
    rect.x > pane.width ||
    rect.y > pane.height ||
    rect.x + rect.width < 0 ||
    rect.y + rect.height < 0
  );
}
