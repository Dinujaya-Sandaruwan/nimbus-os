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

/** The frozen rows' and columns' extent on screen, in pixels at the sheet's zoom. */
export function frozenSize(sheet: Sheet, axes: SheetAxes): { width: number; height: number } {
  const { freeze } = sheet;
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
