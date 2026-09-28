import { clear } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote } from '@/system/network/remote';

import { clearFeedMemory } from './feeds';
import { importOpml, parseOpml, toOpml } from './opml';
import { resetLibrary, useLibrary } from './store';

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

const OPML = `<?xml version="1.0"?>
<opml version="1.0"><body>
  <outline text="feeds">
    <outline type="rss" text="Show A" xmlUrl="https://feeds.example/a"/>
    <outline type="rss" title="Show B" text="B" xmlUrl="https://feeds.example/b"/>
    <outline type="rss" text="Again" xmlUrl="https://feeds.example/a"/>
    <outline type="link" text="Not a feed" url="https://example.com"/>
  </outline>
</body></opml>`;

beforeEach(async () => {
  await clear();
  resetLibrary();
  clearFeedMemory();
});

describe('OPML', () => {
  it('lists each feed once, even when nested in folders', () => {
    expect(parseOpml(OPML)).toEqual([
      { url: 'https://feeds.example/a', title: 'Show A' },
      { url: 'https://feeds.example/b', title: 'Show B' },
    ]);
  });

  it('rejects files that are not OPML', () => {
    expect(() => parseOpml('<opml><body>')).toThrow(/OPML/);
  });

  it('writes a list that reads back the same', () => {
    const shows = [
      { feedUrl: 'https://feeds.example/a?x=1&y=2', title: 'Tom & "Jerry"', author: '' },
    ];
    expect(parseOpml(toOpml(shows))).toEqual([
      { url: 'https://feeds.example/a?x=1&y=2', title: 'Tom & "Jerry"' },
    ]);
  });

  it('follows the shows it can read and reports the rest', async () => {
    vi.mocked(fetchRemote).mockImplementation((url) =>
      Promise.resolve({
        response: url.endsWith('/a')
          ? new Response('<rss><channel><title>Show A</title></channel></rss>')
          : new Response('nope', { status: 404 }),
        url,
        relayed: false,
      }),
    );
    const progress = vi.fn();
    const result = await importOpml(OPML, progress);
    expect(result).toMatchObject({ added: 1, skipped: 0, failed: [{ title: 'Show B' }] });
    expect(Object.keys(useLibrary.getState().subscriptions)).toEqual(['https://feeds.example/a']);
    expect(progress).toHaveBeenLastCalledWith(2, 2);

    expect((await importOpml(OPML)).skipped).toBe(1);
  });
});
