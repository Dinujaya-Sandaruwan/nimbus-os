/** Opening a PDF from the machine, with failures worded for a reader. */
import { fs } from '@/system/fs';

import { BookError } from '../../shared/errors';

import type { PageSize } from './layout';

import type { PDFDocumentProxy, pdfjs } from '@/lib/pdf';

export interface PdfBook {
  /** pdf.js itself, which is only loaded once a PDF opens. */
  lib: typeof pdfjs;
  doc: PDFDocumentProxy;
  /** What every page is taken to measure until its real size has loaded. */
  firstSize: PageSize;
  title: string;
  author: string;
  pageCount: number;
  dispose: () => void;
}

const nameOf = (path: string) => (path.split('/').pop() ?? 'Document').replace(/\.pdf$/i, '');

function metaText(info: unknown, key: string): string {
  if (typeof info !== 'object' || info === null) return '';
  const value = (info as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** Producers fill the title with file names and tool output, which read worse than the file's name. */
export function usableTitle(title: string): boolean {
  return (
    title.length > 1 &&
    !/\.(pdf|docx?|indd|qxd|tex|dvi|ps)$/i.test(title) &&
    !/^(untitled|microsoft word\b)/i.test(title) &&
    !/\boutput$/i.test(title)
  );
}

export async function openPdf(path: string): Promise<PdfBook> {
  const { pdfjs, loadPdf } = await import('@/lib/pdf');
  let data: Uint8Array;
  try {
    data = await fs.read(path);
  } catch {
    throw new BookError('missing', 'The file could not be read. It may have been moved or deleted.');
  }
  const task = loadPdf(data);
  let doc: PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (error) {
    void task.destroy();
    if (error instanceof pdfjs.PasswordException) {
      throw new BookError('password', "It's protected with a password, and Books can't ask for one yet.");
    }
    throw new BookError('damaged', "The file isn't a readable PDF.");
  }
  if (doc.numPages === 0) {
    void task.destroy();
    throw new BookError('empty', 'This PDF has no pages.');
  }
  const { info } = await doc.getMetadata().catch(() => ({ info: null }));
  const title = metaText(info, 'Title');
  const named = usableTitle(title);
  const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
  return {
    lib: pdfjs,
    doc,
    firstSize: { width, height },
    title: named ? title : nameOf(path),
    // Whoever filled in a tool's name as the title was naming themselves here, not the writer.
    author: named ? metaText(info, 'Author') : '',
    pageCount: doc.numPages,
    dispose: () => {
      void task.destroy();
    },
  };
}
