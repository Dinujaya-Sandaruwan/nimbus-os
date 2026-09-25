/**
 * The Web app's history and bookmarks, kept in the browser's IndexedDB
 * (not on the Linux disk, like any browser profile).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

export interface Visit {
  url: string;
  title: string;
  /** Last visit, in milliseconds since the epoch. */
  time: number;
  count: number;
}

export interface Bookmark {
  url: string;
  title: string;
}

const MAX_HISTORY = 1000;

/** What a new profile starts with on its start page. */
export const DEFAULT_BOOKMARKS: Bookmark[] = [
  { url: 'https://en.wikipedia.org/wiki/Main_Page', title: 'Wikipedia' },
  { url: 'https://developer.mozilla.org/en-US/', title: 'MDN Web Docs' },
  { url: 'https://news.ycombinator.com/', title: 'Hacker News' },
  { url: 'https://pkgs.alpinelinux.org/packages', title: 'Alpine Packages' },
  { url: 'https://www.gutenberg.org/', title: 'Project Gutenberg' },
  { url: 'https://pypi.org/', title: 'PyPI' },
];

interface BrowsingState {
  /** Most recent first, one entry per address. */
  history: Visit[];
  bookmarks: Bookmark[];
  recordVisit: (url: string, title: string, now?: number) => void;
  /** Updates the title of a page already in history. */
  updateTitle: (url: string, title: string) => void;
  removeVisit: (url: string) => void;
  clearHistory: () => void;
  toggleBookmark: (bookmark: Bookmark) => void;
}

export const useBrowsingStore = create<BrowsingState>()(
  persist(
    (set) => ({
      history: [],
      bookmarks: DEFAULT_BOOKMARKS,
      recordVisit: (url, title, now = Date.now()) =>
        set((state) => {
          const previous = state.history.find((v) => v.url === url);
          const visit: Visit = {
            url,
            // Empty titles (a page still loading) keep what was known.
            title: title !== '' ? title : (previous?.title ?? url),
            time: now,
            count: (previous?.count ?? 0) + 1,
          };
          return {
            history: [visit, ...state.history.filter((v) => v.url !== url)].slice(0, MAX_HISTORY),
          };
        }),
      updateTitle: (url, title) =>
        set((state) => {
          if (!title || !state.history.some((v) => v.url === url && v.title !== title))
            return state;
          return { history: state.history.map((v) => (v.url === url ? { ...v, title } : v)) };
        }),
      removeVisit: (url) =>
        set((state) => ({ history: state.history.filter((v) => v.url !== url) })),
      clearHistory: () => set({ history: [] }),
      toggleBookmark: (bookmark) =>
        set((state) =>
          state.bookmarks.some((b) => b.url === bookmark.url)
            ? { bookmarks: state.bookmarks.filter((b) => b.url !== bookmark.url) }
            : { bookmarks: [...state.bookmarks, bookmark] },
        ),
    }),
    {
      name: 'nimbus.browsing',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ history, bookmarks }) => ({ history, bookmarks }),
    },
  ),
);

/** Most visited sites, for the start page. */
export function topSites(history: Visit[], limit = 8): Visit[] {
  return [...history].sort((a, b) => b.count - a.count || b.time - a.time).slice(0, limit);
}

/** History and bookmarks matching typed text, for address suggestions. */
export function suggestions(
  text: string,
  history: Visit[],
  bookmarks: Bookmark[],
  limit = 6,
): { url: string; title: string; bookmark: boolean }[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return [];
  const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').toLowerCase();
  const score = (url: string, title: string) => {
    const address = bare(url);
    if (address.startsWith(needle)) return 3;
    if (address.includes(needle)) return 2;
    if (title.toLowerCase().includes(needle)) return 1;
    return 0;
  };
  const seen = new Set<string>();
  const results: { url: string; title: string; bookmark: boolean; rank: number }[] = [];
  for (const b of bookmarks) {
    const rank = score(b.url, b.title);
    if (rank && !seen.has(b.url)) {
      seen.add(b.url);
      results.push({ ...b, bookmark: true, rank: rank + 0.5 });
    }
  }
  for (const v of history) {
    const rank = score(v.url, v.title);
    if (rank && !seen.has(v.url)) {
      seen.add(v.url);
      results.push({
        url: v.url,
        title: v.title,
        bookmark: false,
        rank: rank + Math.min(v.count, 20) / 100,
      });
    }
  }
  return results
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ url, title, bookmark }) => ({ url, title, bookmark }));
}
