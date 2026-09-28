import { clear } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote } from '@/system/network/remote';

import { cachedFeed, clearFeedMemory, decodeFeed, loadFeed } from './feeds';
import { refreshSubscriptions } from './refresh';
import { enqueue, refOf, resetLibrary, subscribe, useLibrary } from './store';

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

const rss = (items: [string, string][], extra = '') =>
  `<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Show</title>${extra}${items
    .map(
      ([id, date]) =>
        `<item><title>${id}</title><guid>${id}</guid><pubDate>${date}</pubDate><enclosure url="https://cdn.example/${id}.mp3" type="audio/mpeg"/></item>`,
    )
    .join('')}</channel></rss>`;

const serve = (feeds: Record<string, string>) =>
  vi.mocked(fetchRemote).mockImplementation((url) => {
    const body = feeds[url];
    return Promise.resolve({
      response: new Response(body ?? 'missing', { status: body ? 200 : 404 }),
      url,
      relayed: false,
    });
  });

const URL_A = 'https://feeds.example/a';
const OLD = 'Mon, 01 Jan 2024 08:00:00 GMT';
const NEW = 'Mon, 08 Jan 2024 08:00:00 GMT';

beforeEach(async () => {
  await clear();
  resetLibrary();
  clearFeedMemory();
  vi.mocked(fetchRemote).mockReset();
});

describe('loadFeed', () => {
  it('reads a feed once and keeps a copy', async () => {
    serve({ [URL_A]: rss([['one', OLD]]) });
    const feed = await loadFeed(URL_A);
    expect(feed.episodes).toHaveLength(1);
    await loadFeed(URL_A);
    expect(fetchRemote).toHaveBeenCalledTimes(1);
    clearFeedMemory();
    expect((await cachedFeed(URL_A))?.feed.title).toBe('Show');
  });

  it('shares one read between callers', async () => {
    serve({ [URL_A]: rss([['one', OLD]]) });
    await Promise.all([loadFeed(URL_A, { force: true }), loadFeed(URL_A, { force: true })]);
    expect(fetchRemote).toHaveBeenCalledTimes(1);
  });

  it('explains missing feeds', async () => {
    serve({});
    await expect(loadFeed(URL_A)).rejects.toThrow(/no feed/);
  });

  it('decodes the character set the feed declares', () => {
    const latin1 = new Uint8Array([
      ...new TextEncoder().encode('<?xml version="1.0" encoding="ISO-8859-1"?><t>caf'),
      0xe9,
      ...new TextEncoder().encode('</t>'),
    ]);
    expect(decodeFeed(latin1.buffer, 'text/xml')).toContain('café');
    expect(decodeFeed(latin1.buffer, 'text/xml; charset=utf-8')).not.toContain('café');
  });
});

describe('refreshSubscriptions', () => {
  it('finds episodes that came out since the last check', async () => {
    serve({ [URL_A]: rss([['one', OLD]]) });
    subscribe(await loadFeed(URL_A));

    serve({
      [URL_A]: rss([
        ['two', NEW],
        ['one', OLD],
      ]),
    });
    const result = await refreshSubscriptions();
    expect(result.checked).toBe(1);
    expect(result.fresh.map((r) => r.episode.id)).toEqual(['two']);
    expect(useLibrary.getState().subscriptions[URL_A]).toMatchObject({
      unseen: 1,
      newest: Date.parse(NEW),
    });

    // Nothing is new the second time.
    expect((await refreshSubscriptions()).fresh).toEqual([]);
  });

  it('follows a feed that has moved', async () => {
    const moved = 'https://new.example/a';
    serve({ [URL_A]: rss([['one', OLD]]) });
    const feed = await loadFeed(URL_A);
    subscribe(feed);
    enqueue(refOf(feed, feed.episodes[0]!));

    serve({
      [URL_A]: rss([['one', OLD]], `<itunes:new-feed-url>${moved}</itunes:new-feed-url>`),
      [moved]: rss([['one', OLD]]),
    });
    await refreshSubscriptions();
    const state = useLibrary.getState();
    expect(Object.keys(state.subscriptions)).toEqual([moved]);
    expect(state.queue).toEqual([`${moved}#one`]);
  });

  it('reports shows that could not be read', async () => {
    serve({ [URL_A]: rss([['one', OLD]]) });
    subscribe(await loadFeed(URL_A));
    serve({});
    const result = await refreshSubscriptions();
    expect(result.failed).toMatchObject([{ feedUrl: URL_A, title: 'Show' }]);
  });
});
