/**
 * Folder listings already seen, so that opening a folder again draws at once
 * while the worker, which may be busy running the machine, answers.
 */
import type { FileEntry, FsChanges } from '../vm/worker/types';

const LIMIT = 200;

interface Listing {
  entries: FileEntry[];
  ids: Set<number>;
}

const listings = new Map<string, Listing>();

export const listingCache = {
  /** The listing of a folder, which also marks it as the most recently used. */
  get(path: string): FileEntry[] | null {
    const listing = listings.get(path);
    if (!listing) return null;
    listings.delete(path);
    listings.set(path, listing);
    return listing.entries;
  },

  has: (path: string): boolean => listings.has(path),

  set(path: string, entries: FileEntry[]): void {
    listings.delete(path);
    listings.set(path, { entries, ids: new Set(entries.map((entry) => entry.id)) });
    for (const oldest of listings.keys()) {
      if (listings.size <= LIMIT) break;
      listings.delete(oldest);
    }
  },

  /** Forgets a folder and everything below it, for when it's locked or renamed. */
  forget(path: string): void {
    const below = path === '/' ? '/' : `${path}/`;
    for (const known of [...listings.keys()]) {
      if (known === path || known.startsWith(below)) listings.delete(known);
    }
  },

  /** Forgets every listing a change makes out of date. */
  apply(changes: FsChanges): void {
    for (const dir of changes.dirs) listings.delete(dir);
    if (!changes.files.length) return;
    for (const [path, listing] of [...listings]) {
      if (changes.files.some((id) => listing.ids.has(id))) listings.delete(path);
    }
  },

  clear: (): void => listings.clear(),
};
