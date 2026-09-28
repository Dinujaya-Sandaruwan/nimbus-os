import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote } from '@/system/network/remote';

import {
  artworkAt,
  clearDirectoryCache,
  defaultCountry,
  feedUrlOf,
  searchShows,
  topShows,
} from './itunes';

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

const answer = (json: unknown) =>
  vi.mocked(fetchRemote).mockResolvedValueOnce({
    response: Response.json(json),
    url: '',
    relayed: false,
  });

const SHOW = {
  kind: 'podcast',
  collectionId: 1434243584,
  collectionName: 'Lex Fridman Podcast',
  artistName: 'Lex Fridman',
  feedUrl: 'https://lexfridman.com/feed/podcast/',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a.png/100x100bb.jpg',
  primaryGenreName: 'Technology',
  trackCount: 503,
  releaseDate: '2026-08-26T21:47:00Z',
};

beforeEach(() => {
  clearDirectoryCache();
  vi.mocked(fetchRemote).mockReset();
});

describe('searchShows', () => {
  it('finds shows with feeds', async () => {
    answer({ results: [SHOW, { ...SHOW, collectionId: 2, feedUrl: undefined }] });
    const shows = await searchShows('lex', { country: 'gb' });
    expect(shows).toEqual([
      {
        id: '1434243584',
        title: 'Lex Fridman Podcast',
        author: 'Lex Fridman',
        artwork: 'https://is1-ssl.mzstatic.com/image/thumb/a.png/600x600bb.jpg',
        feedUrl: 'https://lexfridman.com/feed/podcast/',
        genre: 'Technology',
        episodeCount: 503,
        updated: Date.parse('2026-08-26T21:47:00Z'),
      },
    ]);
    const url = new URL(String(vi.mocked(fetchRemote).mock.calls[0]?.[0]));
    expect(url.searchParams.get('term')).toBe('lex');
    expect(url.searchParams.get('country')).toBe('gb');
  });

  it('asks once for the same search', async () => {
    answer({ results: [SHOW] });
    await searchShows('lex', { country: 'us' });
    await searchShows('lex', { country: 'us' });
    expect(fetchRemote).toHaveBeenCalledTimes(1);
  });

  it('does not search for nothing', async () => {
    expect(await searchShows('  ')).toEqual([]);
    expect(fetchRemote).not.toHaveBeenCalled();
  });
});

describe('topShows', () => {
  const entry = {
    'im:name': { label: 'Tomorrow, Today' },
    'im:artist': { label: 'Shekhar Natarajan' },
    'im:image': [{ label: 'https://img.example/x.jpg/55x55bb.png' }],
    summary: { label: 'Ideas.' },
    id: { label: 'https://podcasts.apple.com/…', attributes: { 'im:id': '1848156557' } },
    category: { attributes: { label: 'Technology' } },
  };

  it('reads the chart for a genre', async () => {
    answer({ feed: { entry: [entry] } });
    const shows = await topShows({ genre: 1318, country: 'us', limit: 10 });
    expect(shows).toEqual([
      {
        id: '1848156557',
        title: 'Tomorrow, Today',
        author: 'Shekhar Natarajan',
        artwork: 'https://img.example/x.jpg/600x600bb.png',
        genre: 'Technology',
        summary: 'Ideas.',
      },
    ]);
    expect(vi.mocked(fetchRemote).mock.calls[0]?.[0]).toBe(
      'https://itunes.apple.com/us/rss/toppodcasts/limit=10/genre=1318/json',
    );
  });

  it('reads a chart of one', async () => {
    answer({ feed: { entry } });
    expect(await topShows({ country: 'us', limit: 1 })).toHaveLength(1);
  });

  it('looks up the feed of a chart show', async () => {
    answer({ results: [{ ...SHOW, collectionId: 1848156557 }] });
    const [show] = [{ id: '1848156557', title: 'Tomorrow, Today', author: '' }];
    expect(await feedUrlOf(show)).toBe(SHOW.feedUrl);
  });
});

describe('helpers', () => {
  it('reads the region from the language', () => {
    expect(defaultCountry('en-GB')).toBe('gb');
    expect(defaultCountry('si_LK')).toBe('lk');
    expect(defaultCountry('fr')).toBe('us');
  });

  it('asks for larger artwork', () => {
    expect(artworkAt('https://a/b.png/100x100bb.jpg', 300)).toBe('https://a/b.png/300x300bb.jpg');
    expect(artworkAt('https://a/b.jpg', 300)).toBe('https://a/b.jpg');
  });
});
