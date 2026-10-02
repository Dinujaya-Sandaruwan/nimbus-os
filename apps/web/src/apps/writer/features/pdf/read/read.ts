import type { Node as PMNode } from 'prosemirror-model';

import type { DocProperties } from '../../../shared/model/types';

import { buildDocument } from './build';
import { parseFontName, type PdfFont } from './fonts';
import { layout, type PdfItem, type PdfPage } from './layout';

/**
 * Opens a PDF as an editable document, as Word does: pdf.js reads each
 * page's text with its position and font, and the text is reflowed
 * into paragraphs. Pictures, tables' lines and colours aren't kept.
 */

/** The font details pdf.js gives once a page's drawing has been read. */
interface LoadedFont {
  name?: string;
  bold?: boolean;
  italic?: boolean;
  black?: boolean;
}

interface PdfInfoDictionary {
  Title?: string;
  Author?: string;
  Subject?: string;
  Keywords?: string;
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

function properties(info: PdfInfoDictionary): DocProperties {
  const props: DocProperties = {};
  const title = text(info.Title);
  const author = text(info.Author);
  const subject = text(info.Subject);
  const keywords = text(info.Keywords);
  if (title) props.title = title;
  if (author) props.creator = author;
  if (subject) props.subject = subject;
  if (keywords) props.keywords = keywords;
  return props;
}

export async function readPdf(bytes: Uint8Array): Promise<PMNode> {
  const { pdfjs } = await import('@/lib/pdf');
  // pdf.js takes the buffer over, so it's given a copy.
  const task = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const pdf = await task.promise;
    const pages: PdfPage[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      // Reading the drawing loads the page's fonts, whose names say their family and weight.
      await page.getOperatorList();
      const fonts = new Map<string, PdfFont>();
      const fontOf = (id: string): PdfFont => {
        const known = fonts.get(id);
        if (known) return known;
        const loaded = page.commonObjs.has(id) ? (page.commonObjs.get(id) as LoadedFont) : {};
        const font = parseFontName(loaded.name ?? content.styles[id]?.fontFamily ?? 'Calibri', {
          bold: !!loaded.bold || !!loaded.black,
          italic: !!loaded.italic,
        });
        fonts.set(id, font);
        return font;
      };
      const items: PdfItem[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str) continue;
        const [a, b, c, d, e, f] = item.transform as number[];
        // Text turned on its side, such as a margin's label, is left out.
        if (Math.abs(b ?? 0) > 0.01 || Math.abs(c ?? 0) > 0.01 || (a ?? 0) <= 0) continue;
        const point = viewport.convertToViewportPoint(e ?? 0, f ?? 0) as number[];
        items.push({
          text: item.str,
          x: point[0] ?? 0,
          y: point[1] ?? 0,
          width: item.width,
          size: Math.abs(d ?? 0),
          font: fontOf(item.fontName),
        });
      }
      pages.push({ width: viewport.width, height: viewport.height, items });
      page.cleanup();
    }
    const reflowed = layout(pages);
    if (!reflowed.paragraphs.length)
      throw new Error('This PDF has no text to convert. Its pages may be scanned pictures.');
    const metadata = await pdf.getMetadata();
    const first = pages[0];
    return buildDocument(reflowed, {
      width: Math.round(first?.width ?? 612),
      height: Math.round(first?.height ?? 792),
      properties: properties(metadata.info),
    });
  } finally {
    // Ends the worker's copy of the document too.
    void task.destroy();
  }
}
