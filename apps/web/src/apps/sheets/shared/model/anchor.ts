import { columnWidth, rowHeight, type Sheet } from './sheet';

/**
 * Where objects floating over the grid (charts, pictures, shapes) sit. As
 * `.xlsx` drawings do (`xdr:twoCellAnchor`), an object is pinned by two
 * corners, each a cell and an offset into it, so it moves and stretches
 * with the rows and columns under it. Offsets are CSS pixels at 100% zoom,
 * like the sheet's sizes; `.xlsx` keeps them in EMUs (9525 to a pixel).
 */
export interface AnchorPoint {
  row: number;
  col: number;
  /** Pixels below the top of `row`. */
  rowOffset: number;
  /** Pixels right of the left of `col`. */
  colOffset: number;
}

/**
 * Format > Properties: "Move and size with cells" (`twoCell`), "Move but
 * don't size with cells" (`oneCell`) or "Don't move or size with cells"
 * (`absolute`).
 */
export type AnchorBehaviour = 'twoCell' | 'oneCell' | 'absolute';

export interface DrawingAnchor {
  from: AnchorPoint;
  to: AnchorPoint;
  /** Absent is `twoCell`, Excel's default for charts. */
  editAs?: AnchorBehaviour;
}

/** A box on the sheet in pixels from the top-left of cell A1, at 100% zoom. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** EMUs (English Metric Units, as DrawingML measures) to a CSS pixel at 96 dpi. */
export const EMU_PER_PX = 9525;

/** The left edge of column `col`, in pixels from the sheet's left. */
export function columnLeft(sheet: Sheet, col: number): number {
  let left = col * sheet.defaultColWidth;
  for (const [index, width] of sheet.colWidths)
    if (index < col && !sheet.hiddenCols.has(index)) left += width - sheet.defaultColWidth;
  for (const index of sheet.hiddenCols) if (index < col) left -= sheet.defaultColWidth;
  return left;
}

/** The top edge of row `row`, in pixels from the sheet's top. */
export function rowTop(sheet: Sheet, row: number): number {
  let top = row * sheet.defaultRowHeight;
  for (const [index, height] of sheet.rowHeights)
    if (index < row && !sheet.hiddenRows.has(index)) top += height - sheet.defaultRowHeight;
  for (const index of sheet.hiddenRows) if (index < row) top -= sheet.defaultRowHeight;
  return top;
}

/** The point an anchor corner stands for, in sheet pixels. Offsets past a cell's size stop at its edge. */
export function anchorPoint(sheet: Sheet, point: AnchorPoint): { x: number; y: number } {
  return {
    x: columnLeft(sheet, point.col) + Math.min(point.colOffset, columnWidth(sheet, point.col)),
    y: rowTop(sheet, point.row) + Math.min(point.rowOffset, rowHeight(sheet, point.row)),
  };
}

/** The box an anchor covers on the sheet. */
export function anchorRect(sheet: Sheet, anchor: DrawingAnchor): PixelRect {
  const from = anchorPoint(sheet, anchor.from);
  const to = anchorPoint(sheet, anchor.to);
  return {
    x: from.x,
    y: from.y,
    width: Math.max(0, to.x - from.x),
    height: Math.max(0, to.y - from.y),
  };
}

function locate(
  position: number,
  size: (index: number) => number,
  limit: number,
): { index: number; offset: number } {
  let start = 0;
  for (let index = 0; index < limit; index++) {
    const extent = size(index);
    if (position < start + extent || index === limit - 1)
      return { index, offset: Math.max(0, position - start) };
    start += extent;
  }
  return { index: 0, offset: 0 };
}

/** The cell a sheet point falls in, and how far into it. */
export function pointAnchor(sheet: Sheet, x: number, y: number): AnchorPoint {
  const col = locate(Math.max(0, x), (c) => columnWidth(sheet, c), 16384);
  const row = locate(Math.max(0, y), (r) => rowHeight(sheet, r), 1048576);
  return {
    row: row.index,
    col: col.index,
    rowOffset: Math.round(row.offset),
    colOffset: Math.round(col.offset),
  };
}

/** The anchor that pins a box where it is, as moving or resizing an object leaves it. */
export function rectAnchor(sheet: Sheet, rect: PixelRect, editAs?: AnchorBehaviour): DrawingAnchor {
  const anchor: DrawingAnchor = {
    from: pointAnchor(sheet, rect.x, rect.y),
    to: pointAnchor(sheet, rect.x + rect.width, rect.y + rect.height),
  };
  if (editAs && editAs !== 'twoCell') anchor.editAs = editAs;
  return anchor;
}
