import type { SheetAxes } from '../../shared/layout/axes';
import { frozenSize, scrollStart } from '../../shared/layout/axes';
import { usedRange } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { RangeRef } from '../../shared/model/address';

/**
 * How far a sheet scrolls. The sheet runs to row 1,048,576 and column XFD,
 * but as in Excel the scroll bars span the used range and a screen or two
 * past where the sheet is scrolled to, so the thumb stays big enough to
 * drag; scrolling on with the wheel or arrows grows them as it goes.
 */

export interface Extent {
  /** How far the scrolling pane can scroll, in pixels. */
  max: number;
  /** The length the scroll bar spans, which the thumb is the visible part of. */
  span: number;
}

const used = new WeakMap<Sheet, { revision: number; range: RangeRef | undefined }>();

/** The sheet's used range, worked out again only when the workbook has changed. */
export function cachedUsedRange(sheet: Sheet, revision: number): RangeRef | undefined {
  const hit = used.get(sheet);
  if (hit?.revision === revision) return hit.range;
  const range = usedRange(sheet);
  used.set(sheet, { revision, range });
  return range;
}

/** The scroll extent along one axis for a pane `page` pixels long, from `frozen` on. */
function extentOf(
  total: number,
  frozen: number,
  usedEnd: number,
  scroll: number,
  page: number,
): Extent {
  const max = Math.max(0, total - frozen - page);
  const span = Math.min(total - frozen, Math.max(usedEnd - frozen, scroll + page) + page);
  return { max, span: Math.max(span, page) };
}

/** The vertical and horizontal extents for a sheet in a viewport. */
export function scrollExtents(
  sheet: Sheet,
  axes: SheetAxes,
  scroll: { x: number; y: number },
  viewport: { width: number; height: number },
  revision: number,
): { x: Extent; y: Extent } {
  const frozen = frozenSize(sheet, axes);
  const start = scrollStart(sheet, axes);
  const range = cachedUsedRange(sheet, revision);
  const usedBottom = range ? axes.rows.offset(range.bottom + 1) : 0;
  const usedRight = range ? axes.cols.offset(range.right + 1) : 0;
  return {
    y: extentOf(axes.rows.total, start.y, usedBottom, scroll.y, viewport.height - frozen.height),
    x: extentOf(axes.cols.total, start.x, usedRight, scroll.x, viewport.width - frozen.width),
  };
}

/** A scroll position kept within the sheet. */
export function clampScroll(
  sheet: Sheet,
  axes: SheetAxes,
  viewport: { width: number; height: number },
  x: number,
  y: number,
): { x: number; y: number } {
  const frozen = frozenSize(sheet, axes);
  const start = scrollStart(sheet, axes);
  const maxX = Math.max(0, axes.cols.total - start.x - (viewport.width - frozen.width));
  const maxY = Math.max(0, axes.rows.total - start.y - (viewport.height - frozen.height));
  return { x: Math.max(0, Math.min(maxX, x)), y: Math.max(0, Math.min(maxY, y)) };
}
