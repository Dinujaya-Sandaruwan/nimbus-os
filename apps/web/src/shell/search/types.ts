import type { ReactNode } from 'react';

export type SearchCategory = 'Top Hit' | 'Calculator' | 'Applications' | 'Files' | 'System';

export interface SearchResult {
  id: string;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  category: SearchCategory;
  /** Higher is better; results are sorted by score within a category. */
  score: number;
  run: () => void;
}

/** Contributes results to Search. May be asynchronous (e.g. file search). */
export interface SearchProvider {
  id: string;
  search: (query: string, signal: AbortSignal) => SearchResult[] | Promise<SearchResult[]>;
}
