import { clear } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotificationsStore } from '@/stores/notifications';
import { fetchRemote } from '@/system/network/remote';

import { checkDue, checkForEpisodes } from './check';
import { downloadEpisode } from './downloads';
import { clearFeedMemory, loadFeed } from './feeds';
import { resetLibrary, subscribe, updateSubscription, useLibrary } from './store';

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

vi.mock('./downloads', () => ({ downloadEpisode: vi.fn() }));

const rss = (items: [string, string][]) =>
  `<rss><channel><title>Show</title>${items
    .map(
      ([id, date]) =>
        `<item><title>Episode ${id}</title><guid>${id}</guid><pubDate>${date}</pubDate><enclosure url="https://cdn.example/${id}.mp3" type="audio/mpeg"/></item>`,
    )
    .join('')}</channel></rss>`;

const serve = (body: string) =>
  vi
    .mocked(fetchRemote)
    .mockImplementation((url) =>
      Promise.resolve({ response: new Response(body), url, relayed: false }),
    );

const URL_A = 'https://feeds.example/a';
const OLD = 'Mon, 01 Jan 2024 08:00:00 GMT';
const NEW = 'Mon, 08 Jan 2024 08:00:00 GMT';
const NEWER = 'Tue, 09 Jan 2024 08:00:00 GMT';

async function followWithNews(ids: [string, string][]) {
  serve(rss([['one', OLD]]));
  subscribe(await loadFeed(URL_A));
  serve(rss([...ids, ['one', OLD]]));
}

beforeEach(async () => {
  await clear();
  resetLibrary();
  clearFeedMemory();
  useNotificationsStore.setState({ items: [], banners: [] });
  vi.mocked(fetchRemote).mockReset();
  vi.mocked(downloadEpisode).mockReset();
});

describe('checkForEpisodes', () => {
  it('announces a show’s new episodes in one notification', async () => {
    await followWithNews([
      ['three', NEWER],
      ['two', NEW],
    ]);
    await checkForEpisodes();
    expect(useNotificationsStore.getState().items).toMatchObject([
      { appId: 'podcasts', title: 'Show', body: '2 new episodes' },
    ]);
    expect(downloadEpisode).not.toHaveBeenCalled();
  });

  it('downloads new episodes for shows that ask, and stays quiet when asked', async () => {
    await followWithNews([['two', NEW]]);
    updateSubscription(URL_A, { autoDownload: true, notify: false });
    await checkForEpisodes();
    expect(useNotificationsStore.getState().items).toEqual([]);
    expect(vi.mocked(downloadEpisode).mock.calls.map(([ref]) => ref.episode.id)).toEqual(['two']);
  });

  it('shares a check that is already running', async () => {
    await followWithNews([['two', NEW]]);
    const [a, b] = [checkForEpisodes(), checkForEpisodes()];
    expect(a).toBe(b);
    await a;
    expect(fetchRemote).toHaveBeenCalledTimes(2);
  });
});

describe('checkDue', () => {
  it('is due once a show has gone unchecked for the refresh interval', async () => {
    serve(rss([['one', OLD]]));
    subscribe(await loadFeed(URL_A));
    const checked = useLibrary.getState().subscriptions[URL_A]!.checked;
    expect(checkDue(checked + 59 * 60_000)).toBe(false);
    expect(checkDue(checked + 60 * 60_000)).toBe(true);
  });
});
