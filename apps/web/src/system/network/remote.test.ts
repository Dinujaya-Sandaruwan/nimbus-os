import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote, needsRelay, relayedUrl, RemoteError, resetRemote } from './remote';
import { webAccess, type Access } from './web-access';

vi.mock('./web-access', () => ({ webAccess: vi.fn() }));

const PROXY: Access = {
  mode: 'proxy',
  web: 'http://localhost/relay/web',
  files: 'http://localhost/relay/web/fetch',
  token: 'abc',
};
const FEED = 'https://feeds.example.com/show.xml';
const RELAYED = `${PROXY.files}?url=${encodeURIComponent(FEED)}&t=abc`;

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  resetRemote();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(webAccess).mockResolvedValue(PROXY);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchRemote', () => {
  it('asks the site directly first', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<rss/>'));
    const { response, url, relayed } = await fetchRemote(FEED);
    expect(await response.text()).toBe('<rss/>');
    expect(url).toBe(FEED);
    expect(relayed).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(FEED, expect.objectContaining({ credentials: 'omit' }));
  });

  it('falls back to the relay when the site sends no CORS headers', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response('<rss/>', { headers: { 'x-nimbus-url': `${FEED}?final` } }),
      );
    const { url, relayed } = await fetchRemote(FEED);
    expect(relayed).toBe(true);
    expect(url).toBe(`${FEED}?final`);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(RELAYED);
  });

  it('remembers hosts that need the relay', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(() => Promise.resolve(new Response('ok')));
    await fetchRemote(FEED);
    await fetchRemote('https://feeds.example.com/other.xml');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]?.[0]).toMatch(/^http:\/\/localhost\/relay\/web\/fetch/);
  });

  it('passes the site’s own errors through', async () => {
    fetchMock.mockResolvedValueOnce(new Response('gone', { status: 404 }));
    const { response } = await fetchRemote(FEED);
    expect(response.status).toBe(404);
  });

  it('reports the relay’s failures', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        Response.json({ error: 'unreachable', message: 'No answer.' }, { status: 502 }),
      );
    const error = await fetchRemote(FEED).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RemoteError);
    expect(error).toMatchObject({ message: 'No answer.', status: 502 });
  });

  it('gives up without a relay', async () => {
    vi.mocked(webAccess).mockResolvedValue({ mode: 'direct' });
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(fetchRemote(FEED)).rejects.toThrow(/feeds\.example\.com/);
  });

  it('does not retry when cancelled', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(fetchRemote(FEED)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses addresses that are not on the web', async () => {
    await expect(fetchRemote('file:///etc/passwd')).rejects.toBeInstanceOf(RemoteError);
    await expect(fetchRemote('nonsense')).rejects.toBeInstanceOf(RemoteError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('needsRelay', () => {
  it('sends plain HTTP through the relay from an HTTPS desktop', () => {
    expect(needsRelay(new URL('http://a.example/'), 'https:')).toBe(true);
    expect(needsRelay(new URL('http://a.example/'), 'http:')).toBe(false);
    expect(needsRelay(new URL('https://a.example/'), 'https:')).toBe(false);
  });
});

describe('relayedUrl', () => {
  it('is null without a relay', () => {
    expect(relayedUrl({ mode: 'direct' }, FEED)).toBeNull();
    expect(relayedUrl(PROXY, FEED)).toBe(RELAYED);
  });
});
