import { describe, expect, it } from 'vitest';

import { putCell } from '../model/cells';
import { DEFAULT_PAGE_SETUP, type SheetPageSetup } from '../model/pageSetup';
import { createSheet, type Sheet } from '../model/sheet';

import { pageNumber, pagesOf, printableSize, printedNumber, printPages } from './pages';

/** A sheet with something in A1 and at `row`, `col`. */
function filled(row: number, col: number, setup?: Partial<SheetPageSetup>): Sheet {
  const sheet = createSheet(1, 'Sheet1');
  putCell(sheet, 0, 0, { value: 1 });
  putCell(sheet, row, col, { value: 1 });
  if (setup) sheet.pageSetup = { ...DEFAULT_PAGE_SETUP, ...setup };
  return sheet;
}

const spans = (bands: { first: number; last: number }[]) =>
  bands.map((band) => [band.first, band.last]);

describe('pages', () => {
  it('fits US Letter less Normal margins', () => {
    // 8.5 - 1.4 inches across, 11 - 1.5 down, at 96 pixels an inch.
    const size = printableSize(DEFAULT_PAGE_SETUP);
    expect(size.width).toBeCloseTo(681.6);
    expect(size.height).toBe(912);
  });

  it('turns the paper for landscape', () => {
    const size = printableSize({ ...DEFAULT_PAGE_SETUP, orientation: 'landscape' });
    expect(size.width).toBeCloseTo(9.6 * 96);
    expect(size.height).toBe(7 * 96);
  });

  it('prints nothing from an empty sheet', () => {
    expect(pagesOf(createSheet(1, 'Sheet1'))).toBeNull();
  });

  it('breaks the used range into pages, numbered down then over', () => {
    const pages = pagesOf(filled(99, 19))!;
    expect(pages.area).toEqual({ top: 0, left: 0, bottom: 99, right: 19 });
    // 912 / 20 is 45 rows a page; 681.6 / 64 is 10 columns.
    expect(spans(pages.rows)).toEqual([
      [0, 44],
      [45, 89],
      [90, 99],
    ]);
    expect(spans(pages.cols)).toEqual([
      [0, 9],
      [10, 19],
    ]);
    expect(pageNumber(pages, 2, 0)).toBe(3);
    expect(pageNumber(pages, 0, 1)).toBe(4);
  });

  it('numbers over then down when asked', () => {
    const pages = pagesOf(filled(99, 19, { pageOrder: 'overThenDown' }))!;
    expect(pageNumber(pages, 0, 1)).toBe(2);
    expect(printPages(pages).map((page) => [page.rowBand, page.colBand])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
      [2, 0],
      [2, 1],
    ]);
  });

  it('starts numbering at the first page number', () => {
    const pages = pagesOf(filled(99, 0, { firstPageNumber: 5 }))!;
    expect(printPages(pages).map((page) => printedNumber(pages, page))).toEqual([5, 6, 7]);
  });

  it('starts a page at each manual break', () => {
    const sheet = filled(49, 0);
    sheet.pageBreaks = { rows: [10], cols: [] };
    expect(pagesOf(sheet)!.rows).toEqual([
      { first: 0, last: 9, manual: false },
      { first: 10, last: 49, manual: true },
    ]);
  });

  it('prints only the print area, at the scale set', () => {
    const pages = pagesOf(
      filled(0, 0, { printArea: { top: 0, left: 0, bottom: 99, right: 1 }, scale: 50 }),
    )!;
    expect(pages.area).toEqual({ top: 0, left: 0, bottom: 99, right: 1 });
    // At 50% a page holds 1824 pixels: 91 rows.
    expect(spans(pages.rows)).toEqual([
      [0, 90],
      [91, 99],
    ]);
  });

  it('shrinks to fit the pages wide and tall, ignoring manual breaks', () => {
    const sheet = filled(99, 19, { fitTo: { wide: 1, tall: 0 } });
    sheet.pageBreaks = { rows: [], cols: [5] };
    const pages = pagesOf(sheet)!;
    expect(pages.cols).toHaveLength(1);
    expect(pages.scale).toBeLessThanOrEqual(53);
    expect(pages.scale).toBeGreaterThan(45);
    expect(pagesOf(filled(10, 1, { fitTo: { wide: 1, tall: 1 } }))!.scale).toBe(100);
  });

  it('leaves room for titles on the pages they repeat on', () => {
    const pages = pagesOf(filled(99, 0, { titleRows: { first: 0, last: 1 } }))!;
    // The first page holds its own titles; later ones lose two rows to them.
    expect(spans(pages.rows)).toEqual([
      [0, 44],
      [45, 87],
      [88, 99],
    ]);
    expect(pages.titleRows).toEqual({ first: 0, last: 1 });
  });
});
