import { frozenSize, SPLIT_BAR, type SheetAxes } from '../../shared/layout/axes';
import type { Axis } from '../../shared/layout/axis';
import type { RangeRef } from '../../shared/model/address';
import type { Sheet, SheetSplit } from '../../shared/model/sheet';
import type { PaneGeometry, Rect } from '../../shared/grid/contracts';
import type { Scroll } from '../../shared/store/store';

/**
 * The grid's panes. Without frozen panes there is one; freezing rows,
 * columns or both splits the cell area into up to four, of which only the
 * bottom-right one scrolls both ways. Splitting the window makes up to four
 * that each show the whole sheet: the top ones scroll across with the
 * main one and down on their own, the left ones the other way round.
 */

export type PaneKey = 'corner' | 'top' | 'left' | 'main';

export interface Pane {
  key: PaneKey;
  /** Where the pane sits in the cell area. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** The sheet pixel at the pane's top-left corner. */
  originX: number;
  originY: number;
  /** The rows and columns the pane can show, which bound what it shows when scrolled. */
  rowMin: number;
  rowMax: number;
  colMin: number;
  colMax: number;
}

/** The first and last index visible from `origin` over `length` pixels, within `min`..`max`. */
export function visibleSpan(
  axis: Axis,
  origin: number,
  length: number,
  min: number,
  max: number,
): { first: number; last: number } {
  if (length <= 0 || max < min) return { first: min, last: min - 1 };
  const first = Math.max(min, Math.min(max, axis.indexAt(origin)));
  const last = Math.max(first, Math.min(max, axis.indexAt(origin + length - 1)));
  return { first, last };
}

/** The panes for a sheet scrolled to `scroll` in a cell area of `width` by `height`. */
export function panesOf(
  sheet: Sheet,
  axes: SheetAxes,
  scroll: Scroll,
  width: number,
  height: number,
): Pane[] {
  if (sheet.split && !sheet.freeze) return splitPanes(sheet.split, axes, scroll, width, height);
  const frozenRows = sheet.freeze?.rows ?? 0;
  const frozenCols = sheet.freeze?.cols ?? 0;
  // Panes frozen while scrolled show from the row and column at the top left then.
  const topRow = Math.min(sheet.freeze?.top ?? 0, frozenRows);
  const leftCol = Math.min(sheet.freeze?.left ?? 0, frozenCols);
  const frozen = frozenSize(sheet, axes);
  const fw = Math.min(width, frozen.width);
  const fh = Math.min(height, frozen.height);
  const topY = axes.rows.offset(topRow);
  const leftX = axes.cols.offset(leftCol);
  const lastRow = axes.rows.count - 1;
  const lastCol = axes.cols.count - 1;
  const panes: Pane[] = [];
  const add = (pane: Pane) => {
    if (pane.width > 0 && pane.height > 0) panes.push(pane);
  };
  if (fw > 0 && fh > 0)
    add({
      key: 'corner',
      left: 0,
      top: 0,
      width: fw,
      height: fh,
      originX: leftX,
      originY: topY,
      rowMin: topRow,
      rowMax: frozenRows - 1,
      colMin: leftCol,
      colMax: frozenCols - 1,
    });
  if (fh > 0)
    add({
      key: 'top',
      left: fw,
      top: 0,
      width: width - fw,
      height: fh,
      originX: axes.cols.offset(frozenCols) + scroll.x,
      originY: topY,
      rowMin: topRow,
      rowMax: frozenRows - 1,
      colMin: frozenCols,
      colMax: lastCol,
    });
  if (fw > 0)
    add({
      key: 'left',
      left: 0,
      top: fh,
      width: fw,
      height: height - fh,
      originX: leftX,
      originY: axes.rows.offset(frozenRows) + scroll.y,
      rowMin: frozenRows,
      rowMax: lastRow,
      colMin: leftCol,
      colMax: frozenCols - 1,
    });
  add({
    key: 'main',
    left: fw,
    top: fh,
    width: width - fw,
    height: height - fh,
    originX: axes.cols.offset(frozenCols) + scroll.x,
    originY: axes.rows.offset(frozenRows) + scroll.y,
    rowMin: frozenRows,
    rowMax: lastRow,
    colMin: frozenCols,
    colMax: lastCol,
  });
  return panes;
}

/** A split window's panes, the bars between them taking `SPLIT_BAR` pixels. */
function splitPanes(
  split: SheetSplit,
  axes: SheetAxes,
  scroll: Scroll,
  width: number,
  height: number,
): Pane[] {
  const sx = Math.min(width, split.x);
  const sy = Math.min(height, split.y);
  const mx = sx > 0 ? Math.min(width, sx + SPLIT_BAR) : 0;
  const my = sy > 0 ? Math.min(height, sy + SPLIT_BAR) : 0;
  const whole = { rowMin: 0, rowMax: axes.rows.count - 1, colMin: 0, colMax: axes.cols.count - 1 };
  const all: Pane[] = [
    {
      key: 'corner',
      left: 0,
      top: 0,
      width: sx,
      height: sy,
      originX: split.left,
      originY: split.top,
      ...whole,
    },
    {
      key: 'top',
      left: mx,
      top: 0,
      width: width - mx,
      height: sy,
      originX: scroll.x,
      originY: split.top,
      ...whole,
    },
    {
      key: 'left',
      left: 0,
      top: my,
      width: sx,
      height: height - my,
      originX: split.left,
      originY: scroll.y,
      ...whole,
    },
    {
      key: 'main',
      left: mx,
      top: my,
      width: width - mx,
      height: height - my,
      originX: scroll.x,
      originY: scroll.y,
      ...whole,
    },
  ];
  return all.filter((pane) => pane.width > 0 && pane.height > 0);
}

/** The rows a pane shows. */
export const paneRows = (pane: Pane, axes: SheetAxes) =>
  visibleSpan(axes.rows, pane.originY, pane.height, pane.rowMin, pane.rowMax);

/** The columns a pane shows. */
export const paneCols = (pane: Pane, axes: SheetAxes) =>
  visibleSpan(axes.cols, pane.originX, pane.width, pane.colMin, pane.colMax);

/** A pane's geometry, as overlays get it. */
export function paneGeometry(
  pane: Pane,
  sheet: Sheet,
  axes: SheetAxes,
  scale: number,
): PaneGeometry {
  const x = (col: number) => axes.cols.offset(col) - pane.originX;
  const y = (row: number) => axes.rows.offset(row) - pane.originY;
  const rect = (range: RangeRef): Rect => ({
    left: x(range.left),
    top: y(range.top),
    width: axes.cols.offset(range.right + 1) - axes.cols.offset(range.left),
    height: axes.rows.offset(range.bottom + 1) - axes.rows.offset(range.top),
  });
  return {
    sheet,
    axes,
    scale,
    rows: paneRows(pane, axes),
    cols: paneCols(pane, axes),
    x,
    y,
    rect,
    width: pane.width,
    height: pane.height,
  };
}

/**
 * Widens a span to whole chunks, so the grid draws a few rows and columns
 * either side of those showing and scrolling within a chunk redraws none.
 */
export function chunked(
  span: { first: number; last: number },
  size: number,
  min: number,
  max: number,
): { from: number; to: number } {
  if (span.last < span.first) return { from: span.first, to: span.last };
  return {
    from: Math.max(min, Math.floor(span.first / size) * size),
    to: Math.min(max, Math.ceil((span.last + 1) / size) * size - 1),
  };
}

/** The cell under a point of the cell area, or null when it's off every pane. */
export function cellAtPoint(
  panes: readonly Pane[],
  axes: SheetAxes,
  x: number,
  y: number,
): { row: number; col: number; pane: Pane } | null {
  const pane = panes.find(
    (each) =>
      x >= each.left && x < each.left + each.width && y >= each.top && y < each.top + each.height,
  );
  if (!pane) return null;
  const row = Math.max(
    pane.rowMin,
    Math.min(pane.rowMax, axes.rows.indexAt(pane.originY + y - pane.top)),
  );
  const col = Math.max(
    pane.colMin,
    Math.min(pane.colMax, axes.cols.indexAt(pane.originX + x - pane.left)),
  );
  return { row, col, pane };
}
