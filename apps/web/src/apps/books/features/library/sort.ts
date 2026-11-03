/** Filtering and ordering the shelf. Pure, so it can be tested without files. */
import type { LibraryFilter, LibrarySort } from '../../shared/prefs';
import type { BookState } from '../../shared/types';

export interface ShelfBook {
  id: string;
  path: string;
  name: string;
  format: 'epub' | 'pdf';
  title: string;
  author: string;
  size: number;
  mtime: number;
  state: BookState;
}

export function isReading(state: BookState): boolean {
  return !state.finished && state.lastOpened > 0;
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** Sorts titles the way a shelf does, without their leading article. */
export function titleKey(title: string): string {
  return title.replace(/^(the|a|an)\s+/i, '');
}

/** Family name first, for an author written "First Last". */
export function authorKey(author: string): string {
  const first = author.split(/[,;&]/)[0]?.trim() ?? '';
  const words = first.split(/\s+/);
  return words.length > 1 ? `${words.at(-1) ?? ''} ${words.slice(0, -1).join(' ')}` : first;
}

function matches(book: ShelfBook, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = `${book.title} ${book.author}`.toLowerCase();
  return needle.split(/\s+/).every((word) => hay.includes(word));
}

const FILTERS: Record<LibraryFilter, (book: ShelfBook) => boolean> = {
  all: () => true,
  reading: (book) => isReading(book.state),
  finished: (book) => book.state.finished,
  favourites: (book) => book.state.favourite,
};

export function arrangeShelf(
  books: ShelfBook[],
  filter: LibraryFilter,
  sort: LibrarySort,
  query: string,
): ShelfBook[] {
  const byTitle = (a: ShelfBook, b: ShelfBook) =>
    collator.compare(titleKey(a.title), titleKey(b.title));
  const order: Record<LibrarySort, (a: ShelfBook, b: ShelfBook) => number> = {
    title: byTitle,
    author: (a, b) => collator.compare(authorKey(a.author), authorKey(b.author)) || byTitle(a, b),
    recent: (a, b) => b.state.lastOpened - a.state.lastOpened || byTitle(a, b),
    progress: (a, b) => b.state.progress - a.state.progress || byTitle(a, b),
  };
  return books.filter((book) => FILTERS[filter](book) && matches(book, query)).sort(order[sort]);
}

/** Books under way, the most recently read first. */
export function continueReading(books: ShelfBook[], limit = 12): ShelfBook[] {
  return books
    .filter((book) => isReading(book.state) && book.state.progress > 0)
    .sort((a, b) => b.state.lastOpened - a.state.lastOpened)
    .slice(0, limit);
}

/** The same books in the order they were last seen, so a shelf doesn't reshuffle under the reader. */
export function holdOrder(books: ShelfBook[], ids: readonly string[]): ShelfBook[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  const place = (book: ShelfBook) => rank.get(book.id) ?? ids.length;
  return books.slice().sort((a, b) => place(a) - place(b));
}
