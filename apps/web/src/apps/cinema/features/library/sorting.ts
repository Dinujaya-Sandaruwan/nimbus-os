/** Finding and ordering films, apart from the page so that it can be tested. */
import type { LibrarySort } from '../../shared/prefs';

/** Whether every word searched for is somewhere in the text, in any case. */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export interface SortFacts {
  /** Seconds, once they're known. */
  durationOf: (path: string) => number | null;
  /** When it was last watched, or 0 if never. */
  seenAt: (path: string) => number;
}

/** Films in the order asked for. Those with nothing to go on come last, and ties go by name. */
export function sortFilms<T extends { name: string; path: string }>(
  films: T[],
  sort: LibrarySort,
  { durationOf, seenAt }: SortFacts,
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  const longestFirst = (a: T, b: T) =>
    (durationOf(b.path) ?? -1) - (durationOf(a.path) ?? -1) || byName(a, b);
  const latestFirst = (a: T, b: T) => seenAt(b.path) - seenAt(a.path) || byName(a, b);
  const order = sort === 'length' ? longestFirst : sort === 'recent' ? latestFirst : byName;
  return [...films].sort(order);
}
