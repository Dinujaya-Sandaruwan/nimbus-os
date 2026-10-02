import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import type { EditorView } from 'prosemirror-view';

import { pageCopy } from './pageCopy';
import { picturePdf, type PdfFileInfo, type PdfPagePicture } from './pdfFile';

/**
 * Export › Create PDF: each page drawn as a picture, as sharp as a
 * 192 dpi print, and the pictures put together as a PDF. The pictures
 * keep the pages' look exactly; their text can't be selected.
 */

/** Picture pixels per CSS pixel: 2 × 96 dpi. */
const PIXEL_RATIO = 2;
const QUALITY = 0.9;

async function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', QUALITY);
  });
  if (!blob) throw new Error('A page couldn’t be drawn.');
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * The document's pages as a PDF, `pages` counted from 0; `progress` is told
 * how many are done.
 */
export async function pagesPdf(
  view: EditorView,
  pages: readonly number[],
  paper: { width: number; height: number },
  info: PdfFileInfo,
  progress?: (done: number) => void,
): Promise<Uint8Array> {
  // Drawn off screen, where the window's stylesheets still reach them.
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, {
    position: 'fixed',
    top: '0',
    left: '-100000px',
    pointerEvents: 'none',
  });
  document.body.append(host);
  try {
    const copies = pages.map((index) => pageCopy(view, index));
    for (const copy of copies) if (copy) host.append(copy);
    const fontEmbedCSS = await getFontEmbedCSS(host).catch(() => '');
    const pictures: PdfPagePicture[] = [];
    for (const copy of copies) {
      if (!copy) continue;
      const canvas = await toCanvas(copy, {
        pixelRatio: PIXEL_RATIO,
        backgroundColor: '#fff',
        cacheBust: false,
        fontEmbedCSS,
      });
      pictures.push({
        ...paper,
        jpeg: await jpegOf(canvas),
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
      });
      copy.remove();
      progress?.(pictures.length);
    }
    return picturePdf(pictures, info);
  } finally {
    host.remove();
  }
}
