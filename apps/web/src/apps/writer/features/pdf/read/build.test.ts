import { describe, expect, it } from 'vitest';

import { docAttrs } from '../../../shared/model/document';

import { buildDocument } from './build';
import type { PdfFont } from './fonts';
import type { PdfLayout, PdfLine } from './layout';

const BOLD: PdfFont = { family: 'Arial', bold: true, italic: false };
const PLAIN: PdfFont = { family: 'Arial', bold: false, italic: false };

const line = (y: number, spans: PdfLine['spans']): PdfLine => ({
  page: 0,
  y,
  left: 72,
  right: 540,
  size: 11,
  spans,
});

describe('buildDocument', () => {
  const layout: PdfLayout = {
    paragraphs: [
      {
        lines: [
          line(100, [
            { text: 'Name:', size: 11, font: BOLD },
            { text: '\tAda and her', size: 11, font: PLAIN },
          ]),
          line(113.5, [{ text: 'engine', size: 11, font: PLAIN }]),
        ],
        align: 'justify',
        indentLeft: 0,
        indentFirst: 18,
        line: 13.5,
        spaceBefore: 6,
        pageBreakBefore: false,
        outlineLevel: 1,
      },
    ],
    margins: { top: 60, bottom: 50, left: 72, right: 72 },
  };
  const doc = buildDocument(layout, { width: 612, height: 792, properties: { title: 'Notes' } });

  it('joins a paragraph’s lines, with its fonts as direct formatting and gaps as tabs', () => {
    const paragraph = doc.child(0);
    expect(paragraph.textContent).toBe('Name:\tAda and her engine');
    expect(paragraph.child(0).marks.map((mark) => mark.type.name)).toEqual([
      'font',
      'size',
      'bold',
    ]);
    expect(paragraph.child(1).type.name).toBe('tab');
    expect(paragraph.attrs.props).toEqual({
      spaceBefore: 6,
      spaceAfter: 0,
      line: 13.5,
      lineRule: 'atLeast',
      align: 'justify',
      indentFirst: 18,
      outlineLevel: 1,
    });
  });

  it('sizes the page and margins as the PDF’s, and keeps its title', () => {
    const { page, properties } = docAttrs(doc);
    expect(page).toMatchObject({ width: 612, height: 792, orientation: 'portrait' });
    expect(page.margins).toMatchObject({
      top: 60,
      bottom: 50,
      left: 72,
      right: 72,
      header: 30,
      footer: 25,
    });
    expect(properties.title).toBe('Notes');
  });
});
