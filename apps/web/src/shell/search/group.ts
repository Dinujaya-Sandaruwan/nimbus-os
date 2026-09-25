import type { SearchCategory, SearchResult } from './types';

const ORDER: SearchCategory[] = ['Top Hit', 'Calculator', 'Applications', 'Files', 'System'];
const PER_CATEGORY = 5;

/** Picks a top hit and groups the rest by category. */
export function groupResults(
  results: SearchResult[],
): { category: SearchCategory; items: SearchResult[] }[] {
  if (results.length === 0) return [];
  const sorted = [...results].sort((a, b) => b.score - a.score);
  const top = sorted[0];
  const rest = sorted.slice(1);
  const groups: { category: SearchCategory; items: SearchResult[] }[] = [];
  if (top) groups.push({ category: 'Top Hit', items: [top] });
  for (const category of ORDER.slice(1)) {
    const items = rest.filter((r) => r.category === category).slice(0, PER_CATEGORY);
    if (items.length) groups.push({ category, items });
  }
  return groups;
}
