/**
 * pdf.js, bundled so PDFs open offline, for the apps that read them
 * (Viewer shows them, Writer converts them). Parsing and rendering
 * preparation run in its worker. The "legacy" build is used because the
 * modern one relies on very recent JavaScript
 * (Map.prototype.getOrInsertComputed) that many browsers do not have
 * yet; the legacy build polyfills it.
 *
 * What pdf.js fetches only when a document needs it (decoders for scanned
 * pages, fonts a file doesn't embed, character maps) is bundled too. Without
 * them scanned PDFs draw as blank pages and some text as boxes.
 */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();

const ASSETS = {
  ...import.meta.glob('/node_modules/pdfjs-dist/wasm/*.wasm', {
    query: '?url&no-inline',
    import: 'default',
    eager: true,
    exhaustive: true,
  }),
  ...import.meta.glob('/node_modules/pdfjs-dist/cmaps/*.bcmap', {
    query: '?url&no-inline',
    import: 'default',
    eager: true,
    exhaustive: true,
  }),
  ...import.meta.glob('/node_modules/pdfjs-dist/standard_fonts/*', {
    query: '?url&no-inline',
    import: 'default',
    eager: true,
    exhaustive: true,
  }),
} as Record<string, string>;

const assetUrls = new Map(Object.entries(ASSETS).map(([path, url]) => [path.split('/').pop() ?? path, url]));

/** Hands pdf.js the bundled files by name, as the bundler gives them hashed URLs. */
class BundledData {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const url = assetUrls.get(filename);
    if (!url) throw new Error(`pdf.js asked for a file that isn't bundled: ${filename}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Couldn't load ${filename}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

/** Opens a PDF. Use this rather than pdfjs.getDocument so every PDF can reach the bundled files. */
export function loadPdf(data: Uint8Array) {
  return pdfjs.getDocument({ data, BinaryDataFactory: BundledData });
}

export { pdfjs };
export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
