import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_BOOKMARKS, suggestions, topSites, useBrowsingStore, type Visit } from './browsing';

const visit = (url: string, count: number, time = 0, title = url): Visit => ({
  url,
  title,
  count,
  time,
});

describe('browsing store', () => {
  beforeEach(() => useBrowsingStore.setState({ history: [], bookmarks: DEFAULT_BOOKMARKS }));

  it('keeps one entry per address, most recent first, counting visits', () => {
    const { recordVisit } = useBrowsingStore.getState();
    recordVisit('https://a.test/', 'A', 1);
    recordVisit('https://b.test/', 'B', 2);
    recordVisit('https://a.test/', '', 3);
    const { history } = useBrowsingStore.getState();
    expect(history.map((v) => [v.url, v.title, v.count, v.time])).toEqual([
      ['https://a.test/', 'A', 2, 3],
      ['https://b.test/', 'B', 1, 2],
    ]);
  });

  it('updates titles that arrive after the visit', () => {
    const store = useBrowsingStore.getState();
    store.recordVisit('https://a.test/', '', 1);
    store.updateTitle('https://a.test/', 'Loaded');
    expect(useBrowsingStore.getState().history[0]?.title).toBe('Loaded');
  });

  it('toggles bookmarks', () => {
    const { toggleBookmark } = useBrowsingStore.getState();
    toggleBookmark({ url: 'https://a.test/', title: 'A' });
    expect(useBrowsingStore.getState().bookmarks.at(-1)?.url).toBe('https://a.test/');
    toggleBookmark({ url: 'https://a.test/', title: 'A' });
    expect(useBrowsingStore.getState().bookmarks).toEqual(DEFAULT_BOOKMARKS);
  });
});

describe('topSites', () => {
  it('orders by visits, then recency', () => {
    const sites = topSites([visit('a', 1, 5), visit('b', 3, 1), visit('c', 1, 9)]);
    expect(sites.map((v) => v.url)).toEqual(['b', 'c', 'a']);
  });
});

describe('suggestions', () => {
  const history = [
    visit('https://www.example.org/docs', 5, 0, 'Docs'),
    visit('https://blog.example.org/', 1, 0, 'Blog'),
    visit('https://other.test/', 9, 0, 'Examples of things'),
  ];

  it('ranks address prefixes above other matches', () => {
    expect(suggestions('exa', history, []).map((s) => s.url)).toEqual([
      'https://www.example.org/docs',
      'https://blog.example.org/',
      'https://other.test/',
    ]);
  });

  it('marks bookmarks and does not repeat them from history', () => {
    const results = suggestions('docs', history, [
      { url: 'https://www.example.org/docs', title: 'Docs' },
    ]);
    expect(results).toEqual([
      { url: 'https://www.example.org/docs', title: 'Docs', bookmark: true },
    ]);
  });

  it('suggests nothing for empty input', () => {
    expect(suggestions(' ', history, [])).toEqual([]);
  });
});
