import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote } from '@/system/network/remote';

import { cachedCover, coverKey, lookupCover, sameName, searchServices } from './lookup';

vi.mock('@/system/network/remote', () => ({ fetchRemote: vi.fn() }));

const query = { title: 'Song', artist: 'Radiohead', album: 'In Rainbows (Deluxe)' };

function answer(routes: Record<string, unknown>) {
  vi.mocked(fetchRemote).mockImplementation((url: string) => {
    for (const [part, body] of Object.entries(routes)) {
      if (url.includes(part)) {
        if (body instanceof Error) return Promise.reject(body);
        return Promise.resolve({
          url,
          relayed: false,
          response: new Response(JSON.stringify(body), {
            status: body === 404 ? 404 : 200,
          }),
        });
      }
    }
    return Promise.reject(new Error('unexpected ' + url));
  });
}

const group = {
  id: 'abc',
  score: 100,
  title: 'In Rainbows',
  'artist-credit': [{ name: 'Radiohead' }],
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchRemote).mockReset();
});

describe('sameName', () => {
  it('ignores punctuation and editions', () => {
    expect(sameName('In Rainbows (Deluxe)', 'in rainbows')).toBe(true);
    expect(sameName('Kid A', 'OK Computer')).toBe(false);
    expect(sameName('', 'x')).toBe(false);
  });
});

describe('coverKey', () => {
  it('prefers the album and refuses unknown artists', () => {
    expect(coverKey(query)).toBe('radiohead|in rainbows');
    expect(coverKey({ title: 'Song', artist: 'A', album: 'Unknown Album' })).toBe('a|song');
    expect(coverKey({ title: 'Song', artist: 'Unknown Artist', album: 'X' })).toBeNull();
  });
});

describe('searchServices', () => {
  it('uses the Cover Art Archive when MusicBrainz knows the album', async () => {
    answer({ 'musicbrainz.org': { 'release-groups': [group] }, 'coverartarchive.org': {} });
    const { url } = await searchServices(query);
    expect(url).toBe('https://coverartarchive.org/release-group/abc/front-500');
  });

  it('does not take a different album by the same artist', async () => {
    answer({
      'musicbrainz.org': { 'release-groups': [{ ...group, title: 'Kid A' }] },
      'itunes.apple.com': { results: [] },
    });
    expect(await searchServices(query)).toEqual({ url: null, sure: true });
  });

  it('falls back to iTunes at a larger size', async () => {
    answer({
      'musicbrainz.org': { 'release-groups': [] },
      'itunes.apple.com': {
        results: [
          {
            artistName: 'Radiohead',
            collectionName: 'In Rainbows',
            artworkUrl100: 'https://x.test/a/100x100bb.jpg',
          },
        ],
      },
    });
    expect((await searchServices(query)).url).toBe('https://x.test/a/600x600bb.jpg');
  });

  it('says when an answer cannot be trusted because a service failed', async () => {
    answer({ 'musicbrainz.org': new Error('down'), 'itunes.apple.com': { results: [] } });
    expect(await searchServices(query)).toEqual({ url: null, sure: false });
  });
});

describe('lookupCover', () => {
  it('asks once, shares the answer and remembers it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    answer({ 'musicbrainz.org': { 'release-groups': [group] }, 'coverartarchive.org': {} });
    const both = Promise.all([lookupCover(query), lookupCover(query)]);
    await vi.runAllTimersAsync();
    const [a, b] = await both;
    vi.useRealTimers();
    expect(a).toBe(b);
    expect(a).toContain('coverartarchive');
    const calls = vi.mocked(fetchRemote).mock.calls.length;
    expect(await lookupCover(query)).toBe(a);
    expect(vi.mocked(fetchRemote).mock.calls.length).toBe(calls);
  });

  it('remembers a miss for a while, then asks again', () => {
    localStorage.setItem(
      'pepol.music.covers',
      JSON.stringify({ 'radiohead|in rainbows': { url: null, at: 1000 } }),
    );
    expect(cachedCover(query, 2000)).toBeNull();
    expect(cachedCover(query, 1000 + 31 * 24 * 60 * 60 * 1000)).toBeUndefined();
  });
});
