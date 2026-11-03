/** Draws a PDF's first page as a cover. pdf.js loads only when a PDF first needs this. */

/** About what the pack's sidecars are. */
const COVER_HEIGHT = 600;
const COVER_QUALITY = 0.82;

/** The first page as an image, or null if it can't be drawn. Takes over `data`'s buffer. */
export async function pdfCover(data: Uint8Array, signal?: AbortSignal): Promise<Blob | null> {
  const { pdfjs } = await import('@/lib/pdf');
  const task = pdfjs.getDocument({ data });
  const stop = () => void task.destroy();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: COVER_HEIGHT / base.height });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, 'image/webp', COVER_QUALITY);
    });
  } catch {
    return null;
  } finally {
    signal?.removeEventListener('abort', stop);
    void task.destroy();
  }
}
