/**
 * Opening files as documents and writing documents to files.
 */
import type { RGB } from '../engine/color';
import { renderDocument } from '../engine/composite';
import { createPixelLayer, detachBuffers, type Doc } from '../engine/document';
import { readOra, writeOra } from '../engine/ora';
import { createPixels, fillPixels, type Pixels } from '../engine/pixels';
import { resizePixels } from '../engine/transform';
import { decodeImage, encodeImage, pngCodec } from './codec';
import { docToOra, oraToDoc } from './ora-doc';
import { PSD_MIME, readPsdFile } from './psd';

export interface SaveFormat {
  extension: string;
  label: string;
  mime: string;
  /** Keeps layers; the others flatten. */
  layered: boolean;
  /** Has no transparency. */
  opaque: boolean;
  /** Takes a quality setting. */
  lossy: boolean;
}

export const SAVE_FORMATS: SaveFormat[] = [
  {
    extension: 'ora',
    label: 'OpenRaster (keeps layers)',
    mime: 'image/openraster',
    layered: true,
    opaque: false,
    lossy: false,
  },
  {
    extension: 'png',
    label: 'PNG',
    mime: 'image/png',
    layered: false,
    opaque: false,
    lossy: false,
  },
  {
    extension: 'jpg',
    label: 'JPEG',
    mime: 'image/jpeg',
    layered: false,
    opaque: true,
    lossy: true,
  },
  {
    extension: 'webp',
    label: 'WebP',
    mime: 'image/webp',
    layered: false,
    opaque: false,
    lossy: true,
  },
];

export function formatFor(path: string): SaveFormat | null {
  const extension = /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase();
  if (extension === 'jpeg') return SAVE_FORMATS.find((f) => f.extension === 'jpg') ?? null;
  return SAVE_FORMATS.find((f) => f.extension === extension) ?? null;
}

/** Swaps a file name's extension for the format's. */
export function withExtension(name: string, format: SaveFormat): string {
  const stem = name.replace(/\.[^./]+$/, '');
  return `${stem || 'Untitled'}.${format.extension}`;
}

const openNotices = new WeakMap<Doc, string>();

/** Anything the user should know about a file that was just read. */
export const openNotice = (doc: Doc): string | null => openNotices.get(doc) ?? null;

export async function readDocument(bytes: Uint8Array, mime: string, name: string): Promise<Doc> {
  if (mime === PSD_MIME || /\.psd$/i.test(name)) {
    const { doc, dropped } = readPsdFile(bytes);
    if (dropped) {
      const what =
        dropped === 1 ? '1 adjustment or fill layer' : `${dropped} adjustment or fill layers`;
      openNotices.set(doc, `${what} in this PSD couldn’t be read, so colours may differ.`);
    }
    return doc;
  }
  if (mime === 'image/openraster' || /\.ora$/i.test(name)) {
    return oraToDoc(await readOra(bytes), pngCodec);
  }
  const pixels = await decodeImage(bytes, mime);
  const layer = createPixelLayer('Background', pixels);
  return {
    width: pixels.width,
    height: pixels.height,
    resolution: 72,
    layers: [layer],
    activeId: layer.id,
    selection: null,
    guides: [],
  };
}

/** Puts pixels over a solid colour, for formats without transparency. */
export function matte(pixels: Pixels, color: RGB): Pixels {
  const out = fillPixels(createPixels(pixels.width, pixels.height), color.r, color.g, color.b);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const a = (pixels.data[i + 3] ?? 0) / 255;
    for (let c = 0; c < 3; c++) {
      out.data[i + c] = (pixels.data[i + c] ?? 0) * a + (out.data[i + c] ?? 0) * (1 - a);
    }
  }
  return out;
}

export interface WriteOptions {
  /** 0–1 for lossy formats. */
  quality?: number;
  /** Colour under transparent areas for opaque formats. */
  matte?: RGB;
}

export async function writeDocument(
  doc: Doc,
  format: SaveFormat,
  options: WriteOptions = {},
): Promise<Uint8Array> {
  if (format.layered) return writeOra(await docToOra(detachBuffers(doc), pngCodec));
  return encodeExport(exportPixels(doc, format, options), format, options.quality);
}

export interface ExportOptions extends WriteOptions {
  /** Output size as a fraction of the document's. */
  scale?: number;
}

/** The flattened, scaled and matted picture an export writes. */
export function exportPixels(doc: Doc, format: SaveFormat, options: ExportOptions = {}): Pixels {
  let pixels = renderDocument(doc);
  const scale = options.scale ?? 1;
  if (scale !== 1) pixels = resizePixels(pixels, doc.width * scale, doc.height * scale);
  if (format.opaque) pixels = matte(pixels, options.matte ?? { r: 255, g: 255, b: 255 });
  return pixels;
}

export function encodeExport(
  pixels: Pixels,
  format: SaveFormat,
  quality = 0.9,
): Promise<Uint8Array<ArrayBuffer>> {
  return encodeImage(pixels, format.mime, format.lossy ? quality : undefined);
}

/** Pixels of the flattened image as an encoded file, e.g. for the clipboard. */
export function encodeFlat(pixels: Pixels, mime = 'image/png'): Promise<Uint8Array> {
  return encodeImage(pixels, mime);
}
