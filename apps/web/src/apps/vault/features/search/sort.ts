import type { VaultFile } from '../../shared/types';
import { noteTitle } from '../../shared/resolve';

import type { SearchHit } from './engine';

export const SEARCH_SORTS = ['name-asc', 'name-desc', 'modified-desc', 'modified-asc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export function sortedHits(
  hits: readonly SearchHit[],
  sort: SearchSort,
  files: ReadonlyMap<string, VaultFile>,
): SearchHit[] {
  const named = (a: SearchHit, b: SearchHit) =>
    noteTitle(a.rel).localeCompare(noteTitle(b.rel), undefined, { numeric: true });
  const modified = (hit: SearchHit) => files.get(hit.rel)?.mtime ?? 0;
  switch (sort) {
    case 'name-asc':
      return hits.toSorted(named);
    case 'name-desc':
      return hits.toSorted((a, b) => named(b, a));
    case 'modified-desc':
      return hits.toSorted((a, b) => modified(b) - modified(a) || named(a, b));
    case 'modified-asc':
      return hits.toSorted((a, b) => modified(a) - modified(b) || named(a, b));
  }
}
