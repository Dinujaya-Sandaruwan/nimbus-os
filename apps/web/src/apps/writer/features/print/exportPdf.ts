import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import type { EditorView } from 'prosemirror-view';

import { pageCopy } from './pageCopy';
import { picturePdf, type PdfFileInfo, type PdfPagePicture, type PdfWord } from './pdfFile';

/**
 * Export › Create PDF: each page drawn as a picture, as sharp as a
 * 192 dpi print, and the pictures put together as a PDF. The pictures
 * keep the pages' look exactly, and each page's words lie over its picture
 * as invisible text so they can be selected, searched and read aloud.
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

/** How wide text is in Helvetica, whose widths Arimo shares, per point of size. */
function helveticaWidths(): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return () => 0;
  context.font = '100px Arimo, Arial, Helvetica, sans-serif';
  return (text) => context.measureText(text).width / 100;
}

/** Where each word on a page copy lies, in points from the page's bottom left. */
function wordsOn(copy: HTMLElement, paper: { width: number; height: number }): PdfWord[] {
  const page = copy.getBoundingClientRect();
  if (!page.width) return [];
  const scale = paper.width / page.width;
  const widthOf = helveticaWidths();
  const words: PdfWord[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const size = parseFloat(getComputedStyle(node.parentElement ?? copy).fontSize) * scale;
    for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const box = range.getBoundingClientRect();
      const natural = widthOf(match[0]) * size;
      if (!box.width || !box.height || !natural) continue;
      words.push({
        text: match[0],
        x: (box.left - page.left) * scale,
        // About where the baseline falls in a line of the word's height.
        y: paper.height - (box.bottom - page.top) * scale + box.height * scale * 0.22,
        size,
        stretch: ((box.width * scale) / natural) * 100,
      });
    }
  }
  return words;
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
      const words = wordsOn(copy, paper);
      const canvas = await toCanvas(copy, {
        pixelRatio: PIXEL_RATIO,
        backgroundColor: '#fff',
        cacheBust: false,
        fontEmbedCSS,
      }).catch((error: unknown) => {
        // A picture that won't load rejects with its bare error event.
        throw error instanceof Event ? new Error('A picture on a page couldn’t be drawn.') : error;
      });
      pictures.push({
        ...paper,
        jpeg: await jpegOf(canvas),
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        words,
      });
      copy.remove();
      progress?.(pictures.length);
    }
    return picturePdf(pictures, info);
  } finally {
    host.remove();
  }
}
