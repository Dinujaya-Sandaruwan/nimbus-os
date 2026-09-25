import { describe, expect, it } from 'vitest';

import { groupResults } from './group';
import type { SearchResult } from './types';

const result = (id: string, category: SearchResult['category'], score: number): SearchResult => ({
  id,
  title: id,
  category,
  score,
  icon: null,
  run: () => undefined,
});

describe('groupResults', () => {
  it('promotes the best result to Top Hit and groups the rest', () => {
    const groups = groupResults([
      result('lock', 'System', 300),
      result('terminal', 'Applications', 900),
      result('text', 'Applications', 400),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['Top Hit', 'Applications', 'System']);
    expect(groups[0]?.items[0]?.id).toBe('terminal');
    expect(groups[1]?.items.map((r) => r.id)).toEqual(['text']);
  });

  it('returns nothing for no results', () => {
    expect(groupResults([])).toEqual([]);
  });
});
