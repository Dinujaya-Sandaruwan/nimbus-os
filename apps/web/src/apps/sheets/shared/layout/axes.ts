import type { Sheet } from '../model/sheet';

import { colAxis, rowAxis, type Axis } from './axis';

/** A sheet's rows and columns at its zoom. */
export interface SheetAxes {
  rows: Axis;
  cols: Axis;
}

const cache = new WeakMap<Sheet, { key: string; axes: SheetAxes }>();

/**
 * A sheet's axes, built again only when `layoutRevision` (which bumps when
 * sizes change) or the zoom differs from last time.
 */
export function sheetAxes(sheet: Sheet, layoutRevision: number): SheetAxes {
  const key = `${layoutRevision}:${sheet.zoom}`;
  const cached = cache.get(sheet);
  if (cached?.key === key) return cached.axes;
  const axes = { rows: rowAxis(sheet), cols: colAxis(sheet) };
  cache.set(sheet, { key, axes });
  return axes;
}

/** A sheet's axes as it prints, whatever its zoom on screen. */
export function fullSizeAxes(sheet: Sheet): SheetAxes {
  const full = { ...sheet, zoom: 100 };
  return { rows: rowAxis(full), cols: colAxis(full) };
}

/** How thick a split window's bars are, in pixels. */
export const SPLIT_BAR = 4;

/**
 * The extent on screen of the panes left of and above the one that
 * scrolls both ways: the frozen rows and columns, or a split's top and
 * left panes with their bars. In pixels at the sheet's zoom.
 */
export function frozenSize(sheet: Sheet, axes: SheetAxes): { width: number; height: number } {
  const { freeze, split } = sheet;
  if (!freeze && split)
    return {
      width: split.x > 0 ? split.x + SPLIT_BAR : 0,
      height: split.y > 0 ? split.y + SPLIT_BAR : 0,
    };
  if (!freeze) return { width: 0, height: 0 };
  return {
    width: Math.max(0, axes.cols.offset(freeze.cols) - axes.cols.offset(freeze.left ?? 0)),
    height: Math.max(0, axes.rows.offset(freeze.rows) - axes.rows.offset(freeze.top ?? 0)),
  };
}

/**
 * Where the scrolling pane starts on the sheet, in pixels: past the frozen
 * rows and columns, which a scroll position counts from.
 */
export function scrollStart(sheet: Sheet, axes: SheetAxes): { x: number; y: number } {
  return {
    x: axes.cols.offset(sheet.freeze?.cols ?? 0),
    y: axes.rows.offset(sheet.freeze?.rows ?? 0),
  };
}

/**
 * Whether a split window's top panes show `row` whole, and its left panes
 * `col`: a cell showing there needn't scroll the main pane to be seen.
 */
export function shownInSplit(
  sheet: Sheet,
  axes: SheetAxes,
  row: number,
  col: number,
): { row: boolean; col: boolean } {
  const split = sheet.freeze ? null : sheet.split;
  if (!split) return { row: false, col: false };
  const within = (axis: Axis, index: number, from: number, length: number) =>
    length > 0 && axis.offset(index) >= from && axis.end(index) <= from + length;
  return {
    row: within(axes.rows, row, split.top, split.y),
    col: within(axes.cols, col, split.left, split.x),
  };
}
