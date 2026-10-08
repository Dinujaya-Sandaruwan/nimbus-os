import { afterEach, describe, expect, it } from 'vitest';

import { putCell } from '../model/cells';
import { createSheet } from '../model/sheet';

import {
  DEFAULT_PAGE_SETUP,
  pageNumber,
  pagesOf,
  printableSize,
  setPageSetupSource,
} from './pages';

afterEach(() => setPageSetupSource(null));

describe('pages', () => {
  it('fits US Letter less Normal margins', () => {
    // 8.5 - 1.4 inches across, 11 - 1.5 down, at 96 pixels an inch.
    const size = printableSize(DEFAULT_PAGE_SETUP);
    expect(size.width).toBeCloseTo(681.6);
    expect(size.height).toBe(912);
  });

  it('prints nothing from an empty sheet', () => {
    expect(pagesOf(createSheet(1, 'Sheet1'))).toBeNull();
  });

  it('breaks the used range into pages, numbered down then over', () => {
    const sheet = createSheet(1, 'Sheet1');
    putCell(sheet, 0, 0, { value: 1 });
    putCell(sheet, 99, 19, { value: 1 });
    const pages = pagesOf(sheet)!;
    expect(pages.area).toEqual({ top: 0, left: 0, bottom: 99, right: 19 });
    // 912 / 20 is 45 rows a page; 681.6 / 64 is 10 columns.
    expect(pages.rows.map((band) => [band.first, band.last])).toEqual([
      [0, 44],
      [45, 89],
      [90, 99],
    ]);
    expect(pages.cols.map((band) => [band.first, band.last])).toEqual([
      [0, 9],
      [10, 19],
    ]);
    expect(pageNumber(pages, 2, 0)).toBe(3);
    expect(pageNumber(pages, 0, 1)).toBe(4);
  });

  it('starts a page at each manual break', () => {
    const sheet = createSheet(1, 'Sheet1');
    putCell(sheet, 0, 0, { value: 1 });
    putCell(sheet, 49, 0, { value: 1 });
    sheet.pageBreaks = { rows: [10], cols: [] };
    const pages = pagesOf(sheet)!;
    expect(pages.rows).toEqual([
      { first: 0, last: 9, manual: false },
      { first: 10, last: 49, manual: true },
    ]);
  });

  it('takes the page setup from a source swapped in', () => {
    const sheet = createSheet(1, 'Sheet1');
    putCell(sheet, 0, 0, { value: 1 });
    setPageSetupSource(() => ({
      ...DEFAULT_PAGE_SETUP,
      printArea: { top: 0, left: 0, bottom: 9, right: 1 },
      scale: 50,
    }));
    const pages = pagesOf(sheet)!;
    expect(pages.area).toEqual({ top: 0, left: 0, bottom: 9, right: 1 });
    expect(pages.rows).toHaveLength(1);
  });
});
