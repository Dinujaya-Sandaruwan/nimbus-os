import { EpubBook } from '../../shared/epub/book';
import { fs } from '@/system/fs';

/** Reads a whole EPUB and opens it. Throws a BookError saying what's wrong if it can't. */
export async function openEpub(path: string): Promise<EpubBook> {
  const bytes = await fs.read(path);
  return EpubBook.open(bytes);
}
