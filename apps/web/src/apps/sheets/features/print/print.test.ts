import { describe, expect, it } from 'vitest';

import { pagesOf } from '../../shared/layout/pages';
import { putCell } from '../../shared/model/cells';
import { DEFAULT_PAGE_SETUP } from '../../shared/model/pageSetup';
import { createSheetsStore, activeSheetOf } from '../../shared/store/store';
import { changePageSetup } from '../../shared/store/pageSetup';

import { headerRuns, type PageFacts } from './headerFooter';
import { pageBlocks, printJob, repeatedTitles } from './job';
import { picturePdf } from './pdfFile';

const facts: PageFacts = {
  page: 3,
  pages: 9,
  date: new Date(2026, 10, 2, 14, 30),
  file: 'Budget.xlsx',
  folder: '/home/me',
  sheet: 'Q1',
};

describe('header and footer codes', () => {
  const text = (source: string) =>
    headerRuns(source, facts)
      .map((run) => run.text)
      .join('');

  it('fills in the page, file and sheet', () => {
    expect(text('Page &P of &N')).toBe('Page 3 of 9');
    expect(text('&F - &A')).toBe('Budget.xlsx - Q1');
    expect(text('&Z&F')).toBe('/home/me/Budget.xlsx');
    expect(text('Fish && chips')).toBe('Fish & chips');
    expect(text('&D')).toBe(facts.date.toLocaleDateString());
  });

  it('reads fonts, sizes and styles', () => {
    expect(headerRuns('a&Bb&Bc', facts)).toEqual([
      { text: 'a' },
      { text: 'b', bold: true },
      { text: 'c', bold: false },
    ]);
    expect(headerRuns('&"Arial,Bold Italic"&14Title', facts)).toEqual([
      { text: 'Title', font: 'Arial', bold: true, italic: true, size: 14 },
    ]);
    expect(text('&K0000FFblue')).toBe('blue');
  });

  it('copes with a code left hanging', () => {
    expect(text('tail&')).toBe('tail');
  });
});

describe('print job', () => {
  function storeWith(rows: number) {
    const store = createSheetsStore();
    const sheet = activeSheetOf(store.getState());
    for (let row = 0; row < rows; row++) putCell(sheet, row, 0, { value: row });
    return store;
  }

  it('numbers pages in order, from the first page number', () => {
    const store = storeWith(200);
    const job = printJob(store, 'active');
    expect(job.length).toBeGreaterThan(1);
    expect(job[0]!.number).toBe(1);
    changePageSetup(store, 'First Page', { firstPageNumber: 7 });
    expect(printJob(store, 'active').map((item) => item.number).slice(0, 2)).toEqual([7, 8]);
  });

  it('prints nothing for an empty sheet', () => {
    expect(printJob(createSheetsStore(), 'active')).toEqual([]);
  });

  it('prints only the selection when that is what is asked for', () => {
    const store = storeWith(200);
    const job = printJob(store, 'selection');
    expect(job).toHaveLength(1);
    expect(job[0]!.page.rows).toMatchObject({ first: 0, last: 0 });
  });

  it('repeats titles only after the page they are on', () => {
    const span = { first: 0, last: 0 };
    expect(repeatedTitles(span, { first: 0, last: 30 })).toBeNull();
    expect(repeatedTitles(span, { first: 31, last: 60 })).toEqual(span);
  });

  it('lays a repeated title above the cells of later pages', () => {
    const store = storeWith(200);
    changePageSetup(store, 'Titles', { titleRows: { first: 0, last: 0 } });
    const [first, second] = printJob(store, 'active');
    expect(pageBlocks(first!).blocks).toHaveLength(1);
    const { blocks } = pageBlocks(second!);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]!.rows).toEqual({ first: 0, last: 0 });
    expect(blocks[1]!.y).toBe(blocks[0]!.height);
  });

  it('counts a chart past the cells as part of what prints', () => {
    const store = storeWith(1);
    const sheet = activeSheetOf(store.getState());
    const area = pagesOf(
      {
        ...sheet,
        charts: [
          {
            anchor: {
              from: { row: 2, col: 2, rowOffset: 0, colOffset: 0 },
              to: { row: 12, col: 8, rowOffset: 0, colOffset: 0 },
            },
          },
        ] as never,
      },
      DEFAULT_PAGE_SETUP,
    )?.area;
    expect(area).toEqual({ top: 0, left: 0, bottom: 12, right: 8 });
  });
});

describe('the PDF file', () => {
  it('writes a well-formed file with one page per picture', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const page = { width: 612, height: 792, jpeg, pixelWidth: 2, pixelHeight: 2 };
    const bytes = picturePdf([page, page], { title: 'Budget (2026)' });
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('/MediaBox [0 0 612 792]');
    expect(text).toContain('/Title (Budget \\(2026\\))');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    // Every entry in the cross-reference table points at the object it says.
    const xrefAt = Number(/startxref\n(\d+)/.exec(text)![1]);
    const entries = text.slice(xrefAt).split('\n').slice(2).filter((line) => line.includes(' 00000 n '));
    entries.forEach((line, index) => {
      const offset = Number(line.slice(0, 10));
      expect(text.slice(offset).startsWith(`${String(index + 1)} 0 obj`)).toBe(true);
    });
  });
});
