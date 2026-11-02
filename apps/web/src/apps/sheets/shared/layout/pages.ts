import type { RangeRef } from '../model/address';
import { usedRange } from '../model/cells';
import {
  pageSetupOf,
  paperSizeOf,
  SCALE_MIN,
  type IndexSpan,
  type SheetPageSetup,
} from '../model/pageSetup';
import { columnWidth, rowHeight, type Sheet } from '../model/sheet';

/**
 * How a sheet falls into printed pages, shared by Page Break Preview, Page
 * Layout view and Print. Pages come from the column widths and row heights
 * at 100%, fitted to the paper less its margins at the print scale (or the
 * scale Fit to works out), with manual breaks starting new pages and print
 * titles taking room on the pages they repeat on.
 *
 *   const pages = pagesOf(sheet);           // null when nothing prints
 *   for (const page of printPages(pages))   // in print order
 *     draw(page.rows, page.cols, page.number);
 *
 * Sizes here are sheet pixels at 100% zoom unless they say inches.
 */

/** Pixels per inch: sheet sizes are CSS pixels at 100%. */
export const PX_PER_INCH = 96;

/** The room Print Headings' letters and numbers take, in sheet pixels. */
export const HEADING_WIDTH = 32;
export const HEADING_HEIGHT = 20;

/** A run of rows or columns printed on the same pages. */
export interface PageBand {
  first: number;
  last: number;
  /** Whether a manual break starts it. */
  manual: boolean;
}

export interface SheetPages {
  /** What prints: the print area, or the used range. */
  area: RangeRef;
  /** The pages' rows, top to bottom, and columns, left to right. */
  rows: PageBand[];
  cols: PageBand[];
  setup: SheetPageSetup;
  /** The percent it prints at: Adjust to's, or what Fit to worked out. */
  scale: number;
  /** The paper in inches, turned for landscape. */
  paper: { width: number; height: number };
  /** Rows printed again at the top of each page, and columns at the left. */
  titleRows: IndexSpan | null;
  titleCols: IndexSpan | null;
}

/** One printed page. */
export interface PrintPage {
  /** 1-based, in print order, before the first page number is applied. */
  index: number;
  /** Which band of `rows` and of `cols` it prints. */
  rowBand: number;
  colBand: number;
  rows: PageBand;
  cols: PageBand;
}

/** The room on a page for cells at `scale` percent, in sheet pixels. */
export function printableSize(
  setup: SheetPageSetup,
  scale: number = setup.scale,
): { width: number; height: number } {
  const { margins } = setup;
  const paper = paperSizeOf(setup);
  const ratio = PX_PER_INCH / (scale / 100);
  const headX = setup.headings ? HEADING_WIDTH : 0;
  const headY = setup.headings ? HEADING_HEIGHT : 0;
  return {
    width: Math.max(1, (paper.width - margins.left - margins.right) * ratio - headX),
    height: Math.max(1, (paper.height - margins.top - margins.bottom) * ratio - headY),
  };
}

/** What repeating titles take from each page they print on. */
interface Titles {
  last: number;
  length: number;
}

/**
 * Splits `first`..`last` into pages `room` pixels long, starting a page at
 * each break. A page starting past the titles has their length less room.
 */
export function splitBands(
  first: number,
  last: number,
  size: (index: number) => number,
  room: number,
  breaks: ReadonlySet<number>,
  titles: Titles | null = null,
): PageBand[] {
  const roomFrom = (start: number) =>
    titles && start > titles.last ? Math.max(1, room - titles.length) : room;
  const out: PageBand[] = [];
  let start = first;
  let used = 0;
  let manual = false;
  let space = roomFrom(first);
  for (let index = first; index <= last; index++) {
    const length = size(index);
    const forced = index > start && breaks.has(index);
    if (forced || (index > start && used + length > space)) {
      out.push({ first: start, last: index - 1, manual });
      start = index;
      used = 0;
      manual = forced;
      space = roomFrom(index);
    }
    used += length;
  }
  out.push({ first: start, last, manual });
  return out;
}

function spanLength(span: IndexSpan, size: (index: number) => number): number {
  let total = 0;
  for (let index = span.first; index <= span.last; index++) total += size(index);
  return total;
}

/** Titles that repeat on pages of `area`: those on rows or columns before its end. */
function titlesFor(span: IndexSpan | null, end: number): IndexSpan | null {
  return span && span.first <= end ? span : null;
}

function paginate(sheet: Sheet, area: RangeRef, setup: SheetPageSetup, scale: number) {
  const room = printableSize(setup, scale);
  const height = (row: number) => rowHeight(sheet, row);
  const width = (col: number) => columnWidth(sheet, col);
  // Fit to ignores manual breaks, as Excel's does.
  const breaks = setup.fitTo ? undefined : sheet.pageBreaks;
  const titleRows = titlesFor(setup.titleRows, area.bottom);
  const titleCols = titlesFor(setup.titleCols, area.right);
  return {
    rows: splitBands(
      area.top,
      area.bottom,
      height,
      room.height,
      new Set(breaks?.rows),
      titleRows && { last: titleRows.last, length: spanLength(titleRows, height) },
    ),
    cols: splitBands(
      area.left,
      area.right,
      width,
      room.width,
      new Set(breaks?.cols),
      titleCols && { last: titleCols.last, length: spanLength(titleCols, width) },
    ),
    titleRows,
    titleCols,
  };
}

/**
 * The largest whole percent, at most 100, at which `area` fits Fit to's
 * pages wide and tall; 10 when nothing smaller fits.
 */
function fitScale(sheet: Sheet, area: RangeRef, setup: SheetPageSetup): number {
  const { wide, tall } = setup.fitTo ?? { wide: 0, tall: 0 };
  const room = printableSize(setup, 100);
  let scale = 100;
  // A first guess from the total size; the loop below makes it exact.
  if (wide > 0) {
    const total = spanLength({ first: area.left, last: area.right }, (c) => columnWidth(sheet, c));
    scale = Math.min(scale, Math.floor((100 * wide * room.width) / Math.max(1, total)));
  }
  if (tall > 0) {
    const total = spanLength({ first: area.top, last: area.bottom }, (r) => rowHeight(sheet, r));
    scale = Math.min(scale, Math.floor((100 * tall * room.height) / Math.max(1, total)));
  }
  scale = Math.max(SCALE_MIN, scale);
  for (; scale > SCALE_MIN; scale--) {
    const { rows, cols } = paginate(sheet, area, setup, scale);
    if ((wide <= 0 || cols.length <= wide) && (tall <= 0 || rows.length <= tall)) break;
  }
  return scale;
}

/** What prints without a print area: the cells in use and the objects floating over them. */
function usedArea(sheet: Sheet): RangeRef | undefined {
  let area = usedRange(sheet);
  for (const { anchor } of [...(sheet.charts ?? []), ...(sheet.pictures ?? [])]) {
    const { from, to } = anchor;
    const box = { top: from.row, left: from.col, bottom: to.row, right: to.col };
    area = area
      ? {
          top: Math.min(area.top, box.top),
          left: Math.min(area.left, box.left),
          bottom: Math.max(area.bottom, box.bottom),
          right: Math.max(area.right, box.right),
        }
      : box;
  }
  return area;
}

/** A sheet's pages, or null when nothing on it prints. */
export function pagesOf(
  sheet: Sheet,
  setup: SheetPageSetup = pageSetupOf(sheet),
): SheetPages | null {
  const area = setup.printArea ?? usedArea(sheet);
  if (!area) return null;
  const scale = setup.fitTo ? fitScale(sheet, area, setup) : setup.scale;
  return { area, setup, scale, paper: paperSizeOf(setup), ...paginate(sheet, area, setup, scale) };
}

/** The 1-based place in print order of the page at a row band and column band. */
export function pageNumber(pages: SheetPages, rowBand: number, colBand: number): number {
  return pages.setup.pageOrder === 'overThenDown'
    ? rowBand * pages.cols.length + colBand + 1
    : colBand * pages.rows.length + rowBand + 1;
}

/** Every page, in print order: down then over, or over then down. */
export function printPages(pages: SheetPages): PrintPage[] {
  const out: PrintPage[] = [];
  pages.rows.forEach((rows, rowBand) =>
    pages.cols.forEach((cols, colBand) =>
      out.push({ index: pageNumber(pages, rowBand, colBand), rowBand, colBand, rows, cols }),
    ),
  );
  return out.sort((a, b) => a.index - b.index);
}

/** The number a page prints with (&P): its place counted from the first page number. */
export const printedNumber = (pages: SheetPages, page: PrintPage): number =>
  (pages.setup.firstPageNumber ?? 1) + page.index - 1;
