import type { RangeRef } from '../model/address';
import { usedRange } from '../model/cells';
import { columnWidth, rowHeight, type Sheet } from '../model/sheet';

/**
 * How a sheet falls into printed pages, for Page Break Preview and Page
 * Layout view. Pages come from the column widths and row heights at 100%,
 * fitted to the paper less its margins at the print scale, with manual
 * breaks forcing a new page; they are numbered down, then over, as Excel
 * prints by default.
 *
 * Where the paper, margins, scale, print area and manual breaks come from
 * is swappable (`setPageSetupSource`): until sheets have a page setup
 * model, the default source gives US Letter portrait at 100% with Excel's
 * Normal margins, and the manual breaks in `sheet.pageBreaks`.
 */

/** Pixels per inch: sheet sizes are CSS pixels at 100%. */
export const PX_PER_INCH = 96;

export interface PageMargins {
  /** In inches, as Page Setup shows them. */
  top: number;
  bottom: number;
  left: number;
  right: number;
  header: number;
  footer: number;
}

export interface PageSetup {
  /** The paper's size in inches, already turned for landscape. */
  paper: { width: number; height: number };
  margins: PageMargins;
  /** Percent the sheet is printed at, 10 to 400. */
  scale: number;
  /** What prints; the used range when absent. */
  printArea: RangeRef | null;
  /** Manual breaks: each row or column that starts a new page. */
  rowBreaks: readonly number[];
  colBreaks: readonly number[];
}

/** Excel's Normal margins. */
export const NORMAL_MARGINS: PageMargins = {
  top: 0.75,
  bottom: 0.75,
  left: 0.7,
  right: 0.7,
  header: 0.3,
  footer: 0.3,
};

/** The page setup Sheets uses before a sheet has its own. */
export const DEFAULT_PAGE_SETUP: PageSetup = {
  paper: { width: 8.5, height: 11 },
  margins: NORMAL_MARGINS,
  scale: 100,
  printArea: null,
  rowBreaks: [],
  colBreaks: [],
};

/** Reads a sheet's page setup. */
export type PageSetupSource = (sheet: Sheet) => PageSetup;

const fromSheet: PageSetupSource = (sheet) => {
  const breaks = sheet.pageBreaks;
  return breaks
    ? { ...DEFAULT_PAGE_SETUP, rowBreaks: breaks.rows, colBreaks: breaks.cols }
    : DEFAULT_PAGE_SETUP;
};

let source: PageSetupSource = fromSheet;

/** Takes page setups from elsewhere, as a page setup model will; null restores the default. */
export function setPageSetupSource(next: PageSetupSource | null): void {
  source = next ?? fromSheet;
}

export const pageSetupOf = (sheet: Sheet): PageSetup => source(sheet);

/** A run of rows or columns printed on the same pages. */
export interface PageBand {
  first: number;
  last: number;
  /** Whether a manual break starts it. */
  manual: boolean;
}

export interface SheetPages {
  /** What prints. */
  area: RangeRef;
  /** The pages' rows, top to bottom, and columns, left to right. */
  rows: PageBand[];
  cols: PageBand[];
  setup: PageSetup;
}

/** The printable size of a page, in sheet pixels at 100%. */
export function printableSize(setup: PageSetup): { width: number; height: number } {
  const { paper, margins, scale } = setup;
  const ratio = PX_PER_INCH / (scale / 100);
  return {
    width: Math.max(1, (paper.width - margins.left - margins.right) * ratio),
    height: Math.max(1, (paper.height - margins.top - margins.bottom) * ratio),
  };
}

/** Splits `first`..`last` into pages `room` pixels long, starting a page at each break. */
function bands(
  first: number,
  last: number,
  size: (index: number) => number,
  room: number,
  breaks: ReadonlySet<number>,
): PageBand[] {
  const out: PageBand[] = [];
  let start = first;
  let used = 0;
  let manual = false;
  for (let index = first; index <= last; index++) {
    const length = size(index);
    const forced = index > start && breaks.has(index);
    if (forced || (index > start && used + length > room)) {
      out.push({ first: start, last: index - 1, manual });
      start = index;
      used = 0;
      manual = forced;
    }
    used += length;
  }
  out.push({ first: start, last, manual });
  return out;
}

/** A sheet's pages, or null when nothing on it prints. */
export function pagesOf(sheet: Sheet, setup: PageSetup = pageSetupOf(sheet)): SheetPages | null {
  const area = setup.printArea ?? usedRange(sheet);
  if (!area) return null;
  const room = printableSize(setup);
  return {
    area,
    rows: bands(
      area.top,
      area.bottom,
      (row) => rowHeight(sheet, row),
      room.height,
      new Set(setup.rowBreaks),
    ),
    cols: bands(
      area.left,
      area.right,
      (col) => columnWidth(sheet, col),
      room.width,
      new Set(setup.colBreaks),
    ),
    setup,
  };
}

/** The 1-based number of the page at a row band and column band: down, then over. */
export const pageNumber = (pages: SheetPages, rowBand: number, colBand: number): number =>
  colBand * pages.rows.length + rowBand + 1;
