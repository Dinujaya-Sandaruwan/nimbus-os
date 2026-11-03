import { isBook } from '@/system/books/covers';
import type { FileEntry } from '@/system/fs';

/** A folder that is mostly books is laid out as a bookshelf, with large covers. */
export function isShelf(entries: FileEntry[]): boolean {
  const books = entries.filter(isBook).length;
  return books > 0 && books * 2 >= entries.length;
}

/** How many items fit across the grid in `container`, which arrow keys move by. */
export function gridColumns(container: HTMLElement | null): number {
  const grid = container?.querySelector('[role="listbox"]');
  const tracks = grid ? getComputedStyle(grid).gridTemplateColumns : '';
  // The browser answers with one length per column that is really there.
  if (tracks.includes('px')) return tracks.trim().split(/\s+/).length;
  return Math.max(1, Math.floor((container?.clientWidth ?? 600) / 104));
}
