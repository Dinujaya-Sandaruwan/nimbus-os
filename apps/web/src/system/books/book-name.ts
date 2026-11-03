/** What a book's file name says about it. Packed books are named "Title - Author.epub". */
import { stem } from '@/system/fs/paths';

export interface BookName {
  title: string;
  author?: string;
}

const SEPARATOR = ' - ';
const MAX_AUTHOR_WORDS = 5;

export function bookFromName(name: string): BookName {
  const words = stem(name).replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const at = words.lastIndexOf(SEPARATOR);
  if (at <= 0) return { title: words || name };
  const title = words.slice(0, at).trim();
  const author = words.slice(at + SEPARATOR.length).trim();
  // "Volume - 2" and "Notes - a long sentence about them" have no author in them.
  const looksLikeName =
    /\p{L}/u.test(author) && !/^\d/.test(author) && author.split(' ').length <= MAX_AUTHOR_WORDS;
  return looksLikeName ? { title, author } : { title: words };
}
