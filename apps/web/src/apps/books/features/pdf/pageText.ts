/** The text of a PDF's pages, read once for search and bookmark excerpts. */
import type { PDFDocumentProxy } from '@/lib/pdf';

import type { PageMetrics, TextRun } from './textMatch';

export interface PageText {
  runs: TextRun[];
  metrics: PageMetrics;
}

export class PageTexts {
  private readonly cache = new Map<number, Promise<PageText>>();

  constructor(private readonly doc: PDFDocumentProxy) {}

  get(number: number): Promise<PageText> {
    let text = this.cache.get(number);
    if (!text) {
      text = this.read(number);
      this.cache.set(number, text);
    }
    return text;
  }

  private async read(number: number): Promise<PageText> {
    const page = await this.doc.getPage(number);
    const content = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });
    const runs: TextRun[] = [];
    for (const item of content.items) {
      if ('str' in item) {
        runs.push({ str: item.str, transform: item.transform as number[], width: item.width, hasEOL: item.hasEOL });
      }
    }
    return {
      runs,
      metrics: { transform: viewport.transform, width: viewport.width, height: viewport.height },
    };
  }
}
