import { describe, expect, it } from 'vitest';

import type { PdfFont } from './fonts';
import { layout, pageLines, type PdfItem, type PdfLine, type PdfPage } from './layout';

const REGULAR: PdfFont = { family: 'Calibri', bold: false, italic: false };
const BOLD: PdfFont = { family: 'Calibri', bold: true, italic: false };

const item = (
  text: string,
  x: number,
  y: number,
  width: number,
  size = 11,
  font = REGULAR,
): PdfItem => ({
  text,
  x,
  y,
  width,
  size,
  font,
});

const page = (items: PdfItem[]): PdfPage => ({ width: 612, height: 792, items });
const textOf = (lines: readonly PdfLine[]) =>
  lines.map((line) => line.spans.map((span) => span.text).join('')).join(' / ');

describe('pageLines', () => {
  it('puts pieces on one baseline into a line, with spaces and tabs for the gaps', () => {
    const lines = pageLines(
      page([
        item('Name', 72, 100, 30),
        item('Ada', 72 + 30 + 60, 100, 20),
        item('Lovelace', 72 + 30 + 60 + 20 + 3, 100.2, 40),
        item('Next line', 72, 115, 50),
      ]),
      0,
    );
    expect(textOf(lines)).toBe('Name\tAda Lovelace / Next line');
    expect(lines[0]?.right).toBe(225);
  });

  it('keeps runs of different fonts apart', () => {
    const [line] = pageLines(
      page([item('Bold', 72, 100, 25, 11, BOLD), item('plain', 100, 100, 25)]),
      0,
    );
    expect(line?.spans.map((span) => [span.text, span.font.bold])).toEqual([
      ['Bold ', true],
      ['plain', false],
    ]);
  });
});

describe('layout', () => {
  it('joins lines that follow a full line into a paragraph', () => {
    const { paragraphs } = layout([
      page([
        item('The quick brown fox jumps over the lazy dog and keeps on running', 72, 100, 468),
        item('along the river bank.', 72, 113.4, 100),
        item('A new paragraph starts here.', 72, 140, 150),
      ]),
    ]);
    expect(paragraphs.map((paragraph) => textOf(paragraph.lines))).toEqual([
      'The quick brown fox jumps over the lazy dog and keeps on running / along the river bank.',
      'A new paragraph starts here.',
    ]);
    expect(paragraphs[0]?.line).toBe(13.5);
    expect(paragraphs[1]?.spaceBefore).toBe(13.5);
  });

  it('starts a paragraph at a list marker', () => {
    const { paragraphs } = layout([
      page([
        item('• First point that runs the whole width of the text on the page here', 72, 100, 468),
        item('• Second point', 72, 113.4, 80),
      ]),
    ]);
    expect(paragraphs).toHaveLength(2);
  });

  it('finds centred headings set larger than the body', () => {
    const { paragraphs } = layout([
      page([
        item('Report', 276, 90, 60, 20, BOLD),
        item('Body text that fills the line from the left margin to the right one', 72, 130, 468),
        item('and ends here.', 72, 143.4, 70),
      ]),
    ]);
    expect(paragraphs[0]).toMatchObject({ align: 'center', outlineLevel: 0, indentLeft: 0 });
    expect(paragraphs[1]).toMatchObject({ align: 'left', outlineLevel: null });
  });

  it('leaves out page numbers and headers repeated on every page', () => {
    const pages = [1, 2].map((number) =>
      page([
        item('Quarterly report', 72, 50, 80, 9),
        item(`Text on page ${number}.`, 72, 100, 80),
        ...(number === 2 ? [item('Near the foot.', 72, 680, 70)] : []),
        item(`Page ${number}`, 290, 760, 30, 9),
      ]),
    );
    const { paragraphs } = layout(pages);
    expect(paragraphs.map((paragraph) => textOf(paragraph.lines))).toEqual([
      'Text on page 1.',
      'Text on page 2.',
      'Near the foot.',
    ]);
    // Page 1 ends well above where the text reaches, so page 2 starts with a break.
    expect(paragraphs[1]?.pageBreakBefore).toBe(true);
  });

  it('gives the text’s extent as the margins', () => {
    const { margins } = layout([
      page([
        item('Wide line reaching the right-hand margin of the page', 90, 100, 432),
        item('Last', 90, 700, 30),
      ]),
    ]);
    expect(margins).toEqual({ top: 89, bottom: 86.5, left: 90, right: 90 });
  });
});
