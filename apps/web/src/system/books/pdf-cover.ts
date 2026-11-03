/** Draws a cover from a PDF's first pages. pdf.js loads only when a PDF first needs this. */

/** About what the pack's sidecars are. */
const COVER_HEIGHT = 600;
const COVER_QUALITY = 0.82;
/** How far into a PDF to look past blank pages for its cover. */
const COVER_PAGES = 3;
/** More letters than this on a page, and it's a page of the book rather than a cover. */
const MAX_COVER_LETTERS = 400;

/** Whether a page's RGBA pixels are all close to one colour. */
export function looksBlank(pixels: ArrayLike<number>): boolean {
  const STEP = 4 * 16;
  let count = 0;
  let sum = 0;
  let squares = 0;
  for (let at = 0; at + 2 < pixels.length; at += STEP) {
    const shade = ((pixels[at] ?? 0) + (pixels[at + 1] ?? 0) + (pixels[at + 2] ?? 0)) / 3;
    count += 1;
    sum += shade;
    squares += shade * shade;
  }
  return count === 0 || squares / count - (sum / count) ** 2 < 9;
}

function toWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((done) => canvas.toBlob(done, 'image/webp', COVER_QUALITY));
}

/**
 * The first page with something to show, as an image. Null if that page is a page of text,
 * if nothing shows, or if it can't be drawn. Takes over `data`'s buffer.
 */
export async function pdfCover(data: Uint8Array, signal?: AbortSignal): Promise<Blob | null> {
  const { pdfjs } = await import('@/lib/pdf');
  const task = pdfjs.getDocument({ data });
  const stop = () => void task.destroy();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const doc = await task.promise;
    for (let number = 1; number <= Math.min(doc.numPages, COVER_PAGES); number += 1) {
      const page = await doc.getPage(number);
      const { items } = await page.getTextContent();
      const letters = items.reduce(
        (sum, item) => sum + ('str' in item ? item.str.trim().length : 0),
        0,
      );
      if (letters > MAX_COVER_LETTERS) return null;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: COVER_HEIGHT / base.height });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height);
      if (pixels && !looksBlank(pixels.data)) return await toWebp(canvas);
    }
    return null;
  } catch {
    return null;
  } finally {
    signal?.removeEventListener('abort', stop);
    void task.destroy();
  }
}
