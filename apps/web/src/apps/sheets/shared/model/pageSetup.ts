import type { RangeRef } from './address';
import type { Sheet } from './sheet';

/**
 * How a sheet prints, as Page Layout and the Page Setup dialog set it:
 * paper, orientation, margins, scaling, print area and titles, what else
 * prints, and the header and footer. Lengths are in inches, as Excel's
 * dialog shows them in the US. A sheet without one prints with Excel's
 * defaults (`DEFAULT_PAGE_SETUP`); read it with `pageSetupOf`.
 */

export type Orientation = 'portrait' | 'landscape';

export interface PageMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** From the paper's top edge to the header, and its bottom edge to the footer. */
  header: number;
  footer: number;
}

/** A header or footer's three sections, in Excel's codes (&P, &N, &D, &T, &F, &A, &Z, &B…). */
export interface HeaderFooter {
  left: string;
  center: string;
  right: string;
}

/** A run of rows or columns, by index, as print titles are. */
export interface IndexSpan {
  first: number;
  last: number;
}

export interface SheetPageSetup {
  /** One of `PAPER_SIZES`' ids. */
  paper: string;
  orientation: Orientation;
  margins: PageMargins;
  /** Adjust to: percent of normal size, 10 to 400. Used when `fitTo` is null. */
  scale: number;
  /**
   * Fit to: at most this many pages wide and tall, 0 meaning as many as
   * needed (Excel's "Automatic"). Never enlarges, and ignores manual breaks.
   */
  fitTo: { wide: number; tall: number } | null;
  /** The number the first page gets; Automatic (1) when null. */
  firstPageNumber: number | null;
  /** What prints; the used range when null. */
  printArea: RangeRef | null;
  /** Rows to repeat at the top of each page, and columns at the left. */
  titleRows: IndexSpan | null;
  titleCols: IndexSpan | null;
  /** Sheet Options: print gridlines and row and column headings. */
  gridlines: boolean;
  headings: boolean;
  blackAndWhite: boolean;
  draft: boolean;
  /** Which way pages are numbered and printed. */
  pageOrder: 'downThenOver' | 'overThenDown';
  centerHorizontally: boolean;
  centerVertically: boolean;
  comments: 'none' | 'atEnd' | 'asDisplayed';
  errors: 'displayed' | 'blank' | 'dash' | 'na';
  header: HeaderFooter;
  footer: HeaderFooter;
  /** Header and footer options; the first and even page's own when these are on. */
  differentFirst: boolean;
  differentOddEven: boolean;
  firstHeader: HeaderFooter;
  firstFooter: HeaderFooter;
  evenHeader: HeaderFooter;
  evenFooter: HeaderFooter;
  scaleWithDocument: boolean;
  alignWithMargins: boolean;
}

export interface PaperSize {
  id: string;
  name: string;
  /** Portrait, in inches. */
  width: number;
  height: number;
  /** The paperSize code `.xlsx` stores. */
  code: number;
}

/** The sizes Page Layout > Size lists, in Excel's order. */
export const PAPER_SIZES: readonly [PaperSize, ...PaperSize[]] = [
  { id: 'letter', name: 'Letter', width: 8.5, height: 11, code: 1 },
  { id: 'legal', name: 'Legal', width: 8.5, height: 14, code: 5 },
  { id: 'executive', name: 'Executive', width: 7.25, height: 10.5, code: 7 },
  { id: 'a4', name: 'A4', width: 8.27, height: 11.69, code: 9 },
  { id: 'a5', name: 'A5', width: 5.83, height: 8.27, code: 11 },
  { id: 'b5', name: 'B5 (JIS)', width: 7.17, height: 10.12, code: 13 },
  { id: 'env10', name: 'Envelope #10', width: 4.12, height: 9.5, code: 20 },
  { id: 'envDL', name: 'Envelope DL', width: 4.33, height: 8.66, code: 27 },
  { id: 'envC5', name: 'Envelope C5', width: 6.38, height: 9.02, code: 28 },
  { id: 'envB5', name: 'Envelope B5', width: 6.93, height: 9.84, code: 34 },
  { id: 'envMonarch', name: 'Envelope Monarch', width: 3.87, height: 7.5, code: 37 },
  { id: 'tabloid', name: 'Tabloid', width: 11, height: 17, code: 3 },
  { id: 'a3', name: 'A3', width: 11.69, height: 16.54, code: 8 },
  { id: 'statement', name: 'Statement', width: 5.5, height: 8.5, code: 6 },
];

/** A paper size by id, Letter when unknown. */
export const paperById = (id: string): PaperSize =>
  PAPER_SIZES.find((each) => each.id === id) ?? PAPER_SIZES[0];

/** Excel's margin presets, as Page Layout > Margins lists them. */
export const MARGIN_PRESETS: readonly { name: string; margins: PageMargins }[] = [
  {
    name: 'Normal',
    margins: { top: 0.75, bottom: 0.75, left: 0.7, right: 0.7, header: 0.3, footer: 0.3 },
  },
  { name: 'Wide', margins: { top: 1, bottom: 1, left: 1, right: 1, header: 0.5, footer: 0.5 } },
  {
    name: 'Narrow',
    margins: { top: 0.75, bottom: 0.75, left: 0.25, right: 0.25, header: 0.3, footer: 0.3 },
  },
];

export const NORMAL_MARGINS: PageMargins = (MARGIN_PRESETS[0] as { margins: PageMargins }).margins;

const NO_TEXT: HeaderFooter = { left: '', center: '', right: '' };

/** How a sheet prints until it's set otherwise: Excel's defaults. */
export const DEFAULT_PAGE_SETUP: SheetPageSetup = {
  paper: 'letter',
  orientation: 'portrait',
  margins: NORMAL_MARGINS,
  scale: 100,
  fitTo: null,
  firstPageNumber: null,
  printArea: null,
  titleRows: null,
  titleCols: null,
  gridlines: false,
  headings: false,
  blackAndWhite: false,
  draft: false,
  pageOrder: 'downThenOver',
  centerHorizontally: false,
  centerVertically: false,
  comments: 'none',
  errors: 'displayed',
  header: NO_TEXT,
  footer: NO_TEXT,
  differentFirst: false,
  differentOddEven: false,
  firstHeader: NO_TEXT,
  firstFooter: NO_TEXT,
  evenHeader: NO_TEXT,
  evenFooter: NO_TEXT,
  scaleWithDocument: true,
  alignWithMargins: true,
};

/** A sheet's page setup, Excel's defaults where it has none. */
export const pageSetupOf = (sheet: Sheet): SheetPageSetup => sheet.pageSetup ?? DEFAULT_PAGE_SETUP;

/** The paper's size in inches, turned for landscape. */
export function paperSizeOf(setup: SheetPageSetup): { width: number; height: number } {
  const { width, height } = paperById(setup.paper);
  return setup.orientation === 'landscape' ? { width: height, height: width } : { width, height };
}

/** The lowest and highest Adjust to percentages Excel takes. */
export const SCALE_MIN = 10;
export const SCALE_MAX = 400;
