import { fullSizeAxes, type SheetAxes } from '../../shared/layout/axes';
import { pagesOf, printPages, type PrintPage, type SheetPages } from '../../shared/layout/pages';
import { pageSetupOf, type IndexSpan } from '../../shared/model/pageSetup';
import type { Sheet } from '../../shared/model/sheet';
import { selectionBounds } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

/**
 * What File > Print prints: the pages of the active sheet, the selection or
 * every sheet, in order, each with the number it prints with.
 */

export type PrintWhat = 'active' | 'workbook' | 'selection';

export interface PrintedSheet {
  sheet: Sheet;
  axes: SheetAxes;
  pages: SheetPages;
}

export interface JobPage {
  from: PrintedSheet;
  page: PrintPage;
  /** The number &P prints. */
  number: number;
}

function printedSheets(store: SheetsStore, what: PrintWhat): PrintedSheet[] {
  const state = store.getState();
  const printed = (sheet: Sheet, pages: SheetPages | null): PrintedSheet[] =>
    pages ? [{ sheet, axes: fullSizeAxes(sheet), pages }] : [];
  if (what === 'workbook')
    return state.engine.workbook.sheets
      .filter((sheet) => sheet.visibility === 'visible')
      .flatMap((sheet) => printed(sheet, pagesOf(sheet)));
  const sheet = activeSheetOf(state);
  if (what === 'active') return printed(sheet, pagesOf(sheet));
  // The selection takes the print area's place.
  const printArea = selectionBounds(state.selection);
  return printed(sheet, pagesOf(sheet, { ...pageSetupOf(sheet), printArea }));
}

/** The pages to print. Numbering runs on across sheets, unless one sets its own first number. */
export function printJob(store: SheetsStore, what: PrintWhat): JobPage[] {
  const out: JobPage[] = [];
  let next = 1;
  for (const from of printedSheets(store, what)) {
    const list = printPages(from.pages);
    if (from.pages.setup.firstPageNumber !== null) next = from.pages.setup.firstPageNumber;
    for (const page of list) out.push({ from, page, number: next++ });
  }
  return out;
}

/** Titles print on a page when they come before what's on it, not on the page they're on. */
export function repeatedTitles(titles: IndexSpan | null, band: IndexSpan): IndexSpan | null {
  return titles && band.first > titles.last ? titles : null;
}

/** A block of a page's cells, at its place on the page. */
export interface PageBlock {
  rows: IndexSpan;
  cols: IndexSpan;
  x: number;
  y: number;
  width: number;
  height: number;
}

const length = (axis: SheetAxes['rows'], span: IndexSpan) =>
  axis.offset(span.last + 1) - axis.offset(span.first);

/** Up to four blocks: the titles the page repeats, and the page's own cells. */
export function pageBlocks({ from, page }: Pick<JobPage, 'from' | 'page'>): {
  blocks: PageBlock[];
  width: number;
  height: number;
} {
  const { axes, pages } = from;
  const across = [repeatedTitles(pages.titleCols, page.cols), page.cols].filter(
    (span): span is IndexSpan => span !== null,
  );
  const down = [repeatedTitles(pages.titleRows, page.rows), page.rows].filter(
    (span): span is IndexSpan => span !== null,
  );
  const blocks: PageBlock[] = [];
  let y = 0;
  let width = 0;
  for (const rows of down) {
    const height = length(axes.rows, rows);
    let x = 0;
    for (const cols of across) {
      const each = length(axes.cols, cols);
      blocks.push({ rows, cols, x, y, width: each, height });
      x += each;
    }
    width = x;
    y += height;
  }
  return { blocks, width, height: y };
}
