/** Where each page of a PDF goes, worked out without touching the page. */
import type { PdfMode } from '../../shared/prefs';

export interface PageSize {
  width: number;
  height: number;
}

export interface Slot {
  page: number;
  left: number;
  width: number;
  height: number;
}

export interface Row {
  index: number;
  top: number;
  height: number;
  slots: Slot[];
}

export interface PdfLayout {
  rows: Row[];
  /** Height of everything, with room for the bars at either end. */
  height: number;
  width: number;
}

export const PAD_TOP = 60;
export const PAD_BOTTOM = 52;
const GAP = 14;
const SPREAD_GAP = 2;
const SIDE = 16;

/** Rows of page numbers. Two-page mode leaves the cover alone, as a book would. */
export function groupPages(count: number, mode: PdfMode): number[][] {
  const rows: number[][] = [];
  if (mode !== 'two') {
    for (let page = 1; page <= count; page++) rows.push([page]);
    return rows;
  }
  if (count > 0) rows.push([1]);
  for (let page = 2; page <= count; page += 2) {
    rows.push(page < count ? [page, page + 1] : [page]);
  }
  return rows;
}

export function rotatedSize(size: PageSize, rotation: number): PageSize {
  return rotation % 180 === 0 ? size : { width: size.height, height: size.width };
}

export function buildLayout(
  sizes: PageSize[],
  mode: PdfMode,
  rotation: number,
  scale: number,
  stageWidth: number,
): PdfLayout {
  const rows: Row[] = [];
  let top = PAD_TOP;
  let widest = 0;
  for (const pages of groupPages(sizes.length, mode)) {
    const shown = pages.map((page) => {
      const size = sizes[page - 1] ?? { width: 612, height: 792 };
      const turned = rotatedSize(size, rotation);
      return { page, width: Math.round(turned.width * scale), height: Math.round(turned.height * scale) };
    });
    const rowWidth = shown.reduce((sum, slot) => sum + slot.width, 0) + SPREAD_GAP * (shown.length - 1);
    widest = Math.max(widest, rowWidth);
    let left = Math.max(SIDE, (stageWidth - rowWidth) / 2);
    const slots = shown.map((slot) => {
      const placed = { ...slot, left: Math.round(left) };
      left += slot.width + SPREAD_GAP;
      return placed;
    });
    const height = Math.max(...shown.map((slot) => slot.height));
    rows.push({ index: rows.length, top, height, slots });
    top += height + GAP;
  }
  return {
    rows,
    height: top - GAP + PAD_BOTTOM,
    width: Math.max(stageWidth, widest + SIDE * 2),
  };
}

/** The last row starting at or above `offset`. */
export function rowAt(rows: Row[], offset: number): number {
  let low = 0;
  let high = rows.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const row = rows[middle];
    if (row && row.top <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function rowOfPage(rows: Row[], page: number): number {
  const index = rows.findIndex((row) => row.slots.some((slot) => slot.page === page));
  return Math.max(0, index);
}

/**
 * The scale that makes pages fit the stage. It goes by the middle page size, so one odd fold-out
 * doesn't make every other page tiny.
 */
export function fitScale(
  sizes: PageSize[],
  mode: PdfMode,
  rotation: number,
  stage: PageSize,
  fit: 'width' | 'page',
): number {
  if (sizes.length === 0 || stage.width <= 0) return 1;
  const turned = sizes.map((size) => rotatedSize(size, rotation));
  const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 1;
  const across = mode === 'two' && sizes.length > 1 ? 2 : 1;
  const width = (stage.width - SIDE * 2 - SPREAD_GAP * (across - 1)) / (middle(turned.map((s) => s.width)) * across);
  if (fit === 'width') return clampScale(width);
  const height = (stage.height - PAD_TOP - PAD_BOTTOM) / middle(turned.map((s) => s.height));
  return clampScale(Math.min(width, height));
}

export const MIN_SCALE = 0.25;
export const MAX_SCALE = 5;

export function clampScale(scale: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
}
