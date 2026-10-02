/**
 * pdf.js, bundled so PDFs open offline, for the apps that read them
 * (Viewer shows them, Writer converts them). Parsing and rendering
 * preparation run in its worker. The "legacy" build is used because the
 * modern one relies on very recent JavaScript
 * (Map.prototype.getOrInsertComputed) that many browsers do not have
 * yet; the legacy build polyfills it.
 */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();

export { pdfjs };
export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
