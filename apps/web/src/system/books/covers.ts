/**
 * Covers for books (EPUB and PDF files), wherever they are. In order:
 *
 *  1. the sidecar the pack ships next to a book, <dir>/.covers/<file name>.webp,
 *     which is what keeps a whole shelf cheap: a small image per book
 *  2. what an earlier look through this file found (cover-cache.ts)
 *  3. the file itself, for books added later. This downloads the whole file,
 *     so it's capped by size, runs a couple at a time and can be cancelled.
 *
 * coverUrl answers null when all of that finds nothing; show generatedCover then.
 */
import { fs, type FileEntry } from '@/system/fs';
import { dirname, join } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { readCachedCover, writeCachedCover } from './cover-cache';
import { epubCover } from './epub-cover';
import { pdfCover } from './pdf-cover';

export { bookFromName } from './book-name';
export { generatedCover } from './generated-cover';

/** A book bigger than this isn't downloaded for its cover. */
export const MAX_EXTRACTED_FILE = 64 * 1024 * 1024;
/** Files taken apart at once; each may be a whole book's download. */
const EXTRACTIONS_AT_ONCE = 2;
/** Blobs kept in memory; the rest are a sidecar or database read away. */
const REMEMBERED = 256;

const remembered = new Map<string, Blob | null>();
let running = 0;
const waiting: (() => void)[] = [];

export function isBook(entry: Pick<FileEntry, 'name' | 'type' | 'mode' | 'targetType'>): boolean {
  const { category } = typeOfEntry(entry);
  return category === 'ebook' || category === 'pdf';
}

function remember(key: string, cover: Blob | null): Blob | null {
  remembered.set(key, cover);
  if (remembered.size > REMEMBERED) {
    const oldest = remembered.keys().next().value;
    if (oldest !== undefined) remembered.delete(oldest);
  }
  return cover;
}

/** Waits for a turn; false if cancelled while waiting. */
async function takeTurn(signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return false;
  if (running < EXTRACTIONS_AT_ONCE) {
    running++;
    return true;
  }
  return new Promise<boolean>((resolve) => {
    const start = () => {
      signal?.removeEventListener('abort', cancel);
      resolve(true);
    };
    const cancel = () => {
      waiting.splice(waiting.indexOf(start), 1);
      resolve(false);
    };
    waiting.push(start);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

function endTurn(): void {
  const next = waiting.shift();
  if (next) next();
  else running--;
}

async function readSidecar(entry: FileEntry): Promise<Blob | null> {
  const path = join(dirname(entry.path), '.covers', `${entry.name}.webp`);
  try {
    if (!(await fs.stat(path))) return null;
    return new Blob([await fs.read(path)], { type: 'image/webp' });
  } catch {
    return null;
  }
}

async function extract(entry: FileEntry, signal?: AbortSignal): Promise<Blob | null> {
  const data = await fs.read(entry.path);
  if (signal?.aborted) return null;
  if (typeOfEntry(entry).category === 'pdf') return pdfCover(data, signal);
  const image = epubCover(data);
  return image ? new Blob([image.data.slice()], { type: image.type }) : null;
}

async function findCover(entry: FileEntry, signal?: AbortSignal): Promise<Blob | null> {
  const key = `${entry.path}:${entry.mtime}:${entry.size}`;
  const known = remembered.get(key);
  if (known !== undefined) return known;

  const sidecar = await readSidecar(entry);
  if (sidecar) return remember(key, sidecar);

  const cached = await readCachedCover(key);
  if (cached !== undefined) return remember(key, cached);

  if (entry.size > MAX_EXTRACTED_FILE) return null;
  if (!(await takeTurn(signal))) return null;
  let cover: Blob | null;
  try {
    cover = await extract(entry, signal);
  } catch {
    // Couldn't be read now, which isn't to say it has no cover: don't remember.
    return null;
  } finally {
    endTurn();
  }
  // Cancelled work says nothing about the book.
  if (signal?.aborted) return null;
  await writeCachedCover(key, cover);
  return remember(key, cover);
}

/**
 * An object URL of a book's cover, or null when it has none (or `signal` cancelled the
 * search). Each call makes its own URL, for the caller to revoke when it's done.
 */
export async function coverUrl(entry: FileEntry, signal?: AbortSignal): Promise<string | null> {
  if (!isBook(entry)) return null;
  const cover = await findCover(entry, signal);
  return cover ? URL.createObjectURL(cover) : null;
}
