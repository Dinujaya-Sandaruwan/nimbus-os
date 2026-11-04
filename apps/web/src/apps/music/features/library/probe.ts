/** Asks the browser about a song file before anything about the queue changes for it. */
import { fs } from '@/system/fs';
import { typeOfName } from '@/system/fs/types';

/** A slow answer isn't a broken file, so past this the player gets to try it. */
const PROBE_LIMIT = 8000;

/** Whether the browser can make sense of this file. */
export async function canDecode(path: string): Promise<boolean> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await fs.read(path);
  } catch {
    return false;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: typeOfName(path).mime }));
  const audio = new Audio();
  audio.preload = 'metadata';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<boolean>((resolve) => {
      audio.addEventListener('loadedmetadata', () => {
        resolve(true);
      });
      audio.addEventListener('error', () => {
        resolve(false);
      });
      timer = setTimeout(() => {
        resolve(true);
      }, PROBE_LIMIT);
      audio.src = url;
    });
  } finally {
    clearTimeout(timer);
    audio.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
