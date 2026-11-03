/** Opening a PDF from the machine, with failures worded for a reader. */
import { fs } from '@/system/fs';

import { BookError } from '../../shared/errors';

import type { PDFDocumentProxy } from '@/lib/pdf';

export interface PdfBook {
  doc: PDFDocumentProxy;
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
function usableTitle(title: string): boolean {
  return title.length > 1 && !/\.(pdf|docx?|indd|qxd|tex|dvi|ps)$/i.test(title) && !/^untitled/i.test(title);
}

export async function openPdf(path: string): Promise<PdfBook> {
  const { pdfjs } = await import('@/lib/pdf');
  let data: Uint8Array;
  try {
    data = await fs.read(path);
  } catch {
    throw new BookError('missing', 'The file could not be read. It may have been moved or deleted.');
  }
  const task = pdfjs.getDocument({ data });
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
  return {
    doc,
    title: usableTitle(title) ? title : nameOf(path),
    author: metaText(info, 'Author'),
    pageCount: doc.numPages,
    dispose: () => {
      void task.destroy();
    },
  };
}
