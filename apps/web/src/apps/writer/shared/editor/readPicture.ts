import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';

/** A picture read from a file: its data and the size it was drawn at. */
export interface PictureFile {
  src: string;
  width: number;
  height: number;
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('The picture could not be read'));
    reader.readAsDataURL(blob);
  });
}

function naturalSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('The picture could not be shown'));
    image.src = src;
  });
}

/**
 * A picture file from the file system, kept as a data URL so it travels
 * with the document, as Word embeds the pictures it inserts and the
 * pictures it marks pages with.
 */
export async function readPicture(path: string): Promise<PictureFile> {
  const bytes = await fs.read(path);
  const src = await dataUrl(new Blob([bytes], { type: typeOfName(basename(path)).mime }));
  return { src, ...(await naturalSize(src)) };
}
