import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';

import type { PictureFile } from './commands';

/** What Excel opens everywhere; anything else goes in as a PNG. */
const KEPT = ['image/png', 'image/jpeg', 'image/gif'];

function decode(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The picture could not be read'));
    image.src = url;
  });
}

function asPng(image: HTMLImageElement): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The picture could not be converted'));
    }, 'image/png');
  });
}

/** A picture pasted or read from a file, in a format a workbook may hold. Rejects if it isn't one. */
export async function readPictureBlob(blob: Blob, name: string): Promise<PictureFile> {
  const url = URL.createObjectURL(blob);
  try {
    const image = await decode(url);
    const { naturalWidth: width, naturalHeight: height } = image;
    if (width === 0 || height === 0) throw new Error('The picture has no size');
    const kept = KEPT.includes(blob.type) ? blob : await asPng(image);
    return { name, mime: kept.type, data: new Uint8Array(await kept.arrayBuffer()), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A picture file from the machine's file system. */
export async function readPictureFile(path: string): Promise<PictureFile> {
  const name = basename(path);
  const bytes = await fs.read(path);
  const blob = new Blob([bytes], { type: typeOfName(name).mime });
  return readPictureBlob(blob, name);
}
