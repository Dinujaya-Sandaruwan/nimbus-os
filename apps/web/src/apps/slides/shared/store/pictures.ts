/** Turning a file into a picture on the slide. */
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename, extension } from '@/system/fs/paths';

import { addPicture, type Store } from './ops';

const IMAGE_EXTENSIONS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
};

/** What a PowerPoint file can hold as it is; the rest go in as PNG. */
const KEPT = new Set(['image/png', 'image/jpeg', 'image/gif']);

export const isPictureName = (name: string): boolean =>
  extension(name).toLowerCase() in IMAGE_EXTENSIONS;

export const isPictureEntry = (entry: { name: string; isDirectory?: boolean }): boolean =>
  isPictureName(entry.name);

function asBlobPart(bytes: Uint8Array): BlobPart {
  return bytes as Uint8Array<ArrayBuffer>;
}

async function decoded(bytes: Uint8Array, mime: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([asBlobPart(bytes)], { type: mime }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    // Decoded already, and the drawing below needs nothing further from the URL.
    URL.revokeObjectURL(url);
  }
}

export interface ReadPicture {
  bytes: Uint8Array;
  mime: string;
  ext: string;
  natural: { w: number; h: number };
}

/** Reads a picture's size, and turns kinds PowerPoint can't hold into PNG. */
export async function readPicture(bytes: Uint8Array, name: string): Promise<ReadPicture> {
  const ext = extension(name).toLowerCase();
  const mime = IMAGE_EXTENSIONS[ext] ?? 'image/png';
  const image = await decoded(bytes, mime);
  const w = image.naturalWidth || 480;
  const h = image.naturalHeight || 360;
  // Pixels to points, at the screen's 96 to the inch.
  const natural = { w: w * 0.75, h: h * 0.75 };
  if (KEPT.has(mime)) {
    return { bytes, mime, ext: ext === 'jpeg' ? 'jpg' : ext, natural };
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not draw the picture.');
  context.drawImage(image, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  if (!blob) throw new Error('This browser could not convert the picture.');
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mime: 'image/png',
    ext: 'png',
    natural,
  };
}

/** Puts a picture on the slide, saying so in the notice bar if it can't be read. */
export async function insertPictureBytes(
  store: Store,
  bytes: Uint8Array,
  name: string,
): Promise<void> {
  try {
    const picture = await readPicture(bytes, name);
    addPicture(store, picture.bytes, picture.mime, picture.ext, picture.natural, name);
  } catch {
    store.getState().set({ notice: `${name} couldn't be read as a picture.` });
  }
}

export async function insertPicturePath(store: Store, path: string): Promise<void> {
  try {
    await insertPictureBytes(store, await fs.read(path), basename(path));
  } catch {
    store.getState().set({ notice: `${basename(path)} couldn't be opened.` });
  }
}

export async function insertPictureFile(store: Store, file: File): Promise<void> {
  const fallback = file.type === 'image/jpeg' ? 'picture.jpg' : 'picture.png';
  const name = isPictureName(file.name) ? file.name : fallback;
  await insertPictureBytes(store, new Uint8Array(await file.arrayBuffer()), name);
}

/** The file picker for pictures. */
export async function choosePicture(windowId: string, directory: string): Promise<string | null> {
  return showOpenDialog({
    windowId,
    directory,
    accept: (entry) => isPictureName(entry.name),
    title: 'Insert Picture',
    acceptLabel: 'Insert',
  });
}
