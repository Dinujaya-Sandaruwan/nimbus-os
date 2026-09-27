/**
 * Image files to pixels and back, using the browser's decoders and
 * encoders through a canvas.
 */
import { createPixels, type Pixels } from '../engine/pixels';
import type { PngCodec } from './ora-doc';

export function toCanvas(pixels: Pixels): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas
    .getContext('2d')
    ?.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
  return canvas;
}

export function fromCanvas(source: CanvasImageSource, width: number, height: number): Pixels {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.drawImage(source, 0, 0, width, height);
  const pixels = createPixels(width, height);
  pixels.data.set(ctx.getImageData(0, 0, width, height).data);
  return pixels;
}

/** Largest side Studio opens, to keep memory in check. */
export const MAX_SIDE = 16384;

async function loadElement(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function decodeImage(bytes: Uint8Array, mime: string): Promise<Pixels> {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  if (mime === 'image/svg+xml') {
    // SVGs need an element to decode; one without a size gets a default one.
    const image = await loadElement(blob);
    const width = image.naturalWidth || 1024;
    const height = image.naturalHeight || 1024;
    return fromCanvas(image, width, height);
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'default',
    });
  } catch {
    throw new Error(
      'This picture couldn’t be read. It may be damaged or in an unsupported format.',
    );
  }
  try {
    if (bitmap.width > MAX_SIDE || bitmap.height > MAX_SIDE) {
      throw new Error(`Pictures larger than ${MAX_SIDE} pixels on a side can’t be opened.`);
    }
    return fromCanvas(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export async function encodeImage(
  pixels: Pixels,
  mime: string,
  quality?: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = toCanvas(pixels);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, mime, quality);
  });
  if (!blob) throw new Error('The picture couldn’t be encoded.');
  if (blob.type !== mime) throw new Error(`This browser can’t write ${mime} files.`);
  return new Uint8Array(await blob.arrayBuffer());
}

export const pngCodec: PngCodec = {
  encode: (pixels) => encodeImage(pixels, 'image/png'),
  decode: (bytes) => decodeImage(bytes, 'image/png'),
};
