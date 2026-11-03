import type { TagNode } from '../../shared/links';

export const TAG_SORTS = ['name-asc', 'name-desc', 'count-desc', 'count-asc'] as const;
export type TagSort = (typeof TAG_SORTS)[number];

const ORDER: Record<TagSort, (a: TagNode, b: TagNode) => number> = {
  'name-asc': (a, b) => a.label.localeCompare(b.label),
  'name-desc': (a, b) => b.label.localeCompare(a.label),
  // Names settle ties, so tags with the same count don't shuffle as notes change.
  'count-desc': (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  'count-asc': (a, b) => a.count - b.count || a.label.localeCompare(b.label),
};

export const sortedTags = (nodes: readonly TagNode[], sort: TagSort) => nodes.toSorted(ORDER[sort]);
