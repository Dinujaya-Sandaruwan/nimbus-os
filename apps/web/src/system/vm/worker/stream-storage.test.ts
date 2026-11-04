import { afterEach, describe, expect, it, vi } from 'vitest';

import { isStreamedContent, streamVideos } from './stream-storage';
import type { V86FileStorage } from './v86-internals';

const MB = 1024 * 1024;

/** A file of `size` bytes in which every byte says where it is, mod 251. */
function serve(size: number) {
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit) => {
      const range = (init.headers as Record<string, string>).Range ?? '';
      requests.push(range);
      const [, from = '0', to = '0'] = /bytes=(\d+)-(\d+)/.exec(range) ?? [];
      const start = Number(from);
      const end = Math.min(Number(to), size - 1);
      const body = new Uint8Array(end - start + 1).map((_, i) => (start + i) % 251);
      return Promise.resolve(new Response(body, { status: 206 }));
    }),
  );
  return requests;
}

function storage(): V86FileStorage & { whole: ReturnType<typeof vi.fn> } {
  const whole = vi.fn(() => Promise.resolve(new Uint8Array([1, 2, 3])));
  const store = { baseurl: '/images/rootfs/', read: whole, whole };
  streamVideos(store);
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('reading films in pieces', () => {
  it('knows them by the name their contents are stored under', () => {
    expect(isStreamedContent('../videos/ab.mkv')).toBe(true);
    expect(isStreamedContent('../videos/ab.mp4')).toBe(true);
    expect(isStreamedContent('../music/ab.mp3')).toBe(true);
    expect(isStreamedContent('../music/ab.m4a')).toBe(true);
    expect(isStreamedContent('../books/ab.bin.zst')).toBe(false);
    expect(isStreamedContent(undefined)).toBe(false);
  });

  it('leaves every other file to v86', async () => {
    const requests = serve(10);
    const store = storage();
    await store.read('../books/ab.bin.zst', 0, 3, 3);
    expect(store.whole).toHaveBeenCalledOnce();
    expect(requests).toEqual([]);
  });

  it('fetches only the part being read', async () => {
    const requests = serve(3000 * MB);
    const store = storage();
    const data = await store.read('../videos/a.mkv', 2000 * MB + 5, 10, 3000 * MB);
    expect(requests).toEqual([`bytes=${2000 * MB}-${2004 * MB - 1}`]);
    expect(data?.[0]).toBe((2000 * MB + 5) % 251);
    expect(data).toHaveLength(10);
  });

  it('answers small steps from one fetch', async () => {
    const requests = serve(100 * MB);
    const store = storage();
    for (let at = 0; at < MB; at += 128 * 1024) {
      await store.read('../videos/a.mkv', at, 128 * 1024, 100 * MB);
    }
    expect(requests).toHaveLength(1);
  });

  it('joins a read that crosses a block', async () => {
    serve(100 * MB);
    const store = storage();
    const data = await store.read('../videos/a.mkv', 4 * MB - 2, 4, 100 * MB);
    expect([...(data ?? [])]).toEqual([0, 1, 2, 3].map((i) => (4 * MB - 2 + i) % 251));
  });

  it('stops at the end of the file', async () => {
    serve(10);
    const store = storage();
    const data = await store.read('../videos/a.mkv', 8, 100, 10);
    expect([...(data ?? [])]).toEqual([8, 9]);
  });

  it('reports a server that does not answer with the range', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 404 }))),
    );
    const store = storage();
    await expect(store.read('../videos/gone.mkv', 0, 4, 10)).rejects.toThrow('404');
  });
});
