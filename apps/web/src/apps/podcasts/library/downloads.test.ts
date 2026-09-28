import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fs } from '@/system/fs';
import { fetchRemote } from '@/system/network/remote';

import type { Episode } from '../feeds/types';

import {
  cancelDownload,
  deleteDownload,
  downloadEpisode,
  extensionFor,
  resetDownloads,
  safeName,
  useDownloads,
  verifyDownloads,
} from './downloads';
import { refOf, resetLibrary, setDownload, useLibrary } from './store';

// `fs.write` is a method, so it is kept apart to spy on.
const write = vi.hoisted(() => vi.fn<(path: string, data: Uint8Array) => Promise<void>>());

vi.mock('@/system/fs', () => ({
  fs: {
    home: vi.fn(() => '/home/user'),
    stat: vi.fn(),
    mkdir: vi.fn(),
    list: vi.fn(),
    write,
    remove: vi.fn(),
  },
}));

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

const SHOW = { url: 'https://feeds.example/show', title: 'The Show', author: 'Host' };

const episode = (id: string, title = `Episode ${id}`): Episode => ({
  id,
  title,
  description: '',
  summary: '',
  published: 1,
  type: 'full',
  explicit: false,
  transcripts: [],
  audio: { url: `https://cdn.example/${id}.mp3`, type: 'audio/mpeg' },
});

/** A pretend disk: paths that exist, and whether each is a folder. */
let disk: Map<string, 'file' | 'directory'>;

function mountDisk(): void {
  disk = new Map([
    ['/home', 'directory'],
    ['/home/user', 'directory'],
  ]);
  vi.mocked(fs.stat).mockImplementation((path) => {
    const type = disk.get(path);
    return Promise.resolve(type ? ({ name: path, path, type } as never) : null);
  });
  vi.mocked(fs.mkdir).mockImplementation((path) => {
    disk.set(path, 'directory');
    return Promise.resolve() as never;
  });
  vi.mocked(fs.list).mockImplementation((dir) =>
    Promise.resolve(
      [...disk.keys()]
        .filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/'))
        .map((p) => ({ name: p.slice(dir.length + 1) })) as never,
    ),
  );
  write.mockImplementation((path) => {
    disk.set(path, 'file');
    return Promise.resolve();
  });
  vi.mocked(fs.remove).mockImplementation((path) => {
    if (!disk.delete(path)) return Promise.reject(new Error('ENOENT'));
    return Promise.resolve();
  });
}

const serveAudio = (body = 'audio-bytes') =>
  vi.mocked(fetchRemote).mockImplementation((url) =>
    Promise.resolve({
      response: new Response(body, {
        headers: { 'content-type': 'audio/mpeg', 'content-length': String(body.length) },
      }),
      url,
      relayed: false,
    }),
  );

const settled = () => vi.waitFor(() => expect(useDownloads.getState().active).toEqual({}));

beforeEach(() => {
  resetLibrary();
  resetDownloads();
  vi.mocked(fetchRemote).mockReset();
  mountDisk();
});

describe('names', () => {
  it('makes titles safe to save', () => {
    expect(safeName('Part 1/2: The Start')).toBe('Part 1 2 The Start');
    expect(safeName('..hidden')).toBe('hidden');
    expect(safeName('  ')).toBe('Untitled');
    expect(safeName('x'.repeat(300))).toHaveLength(120);
  });

  it('picks an extension from the address, else the type', () => {
    expect(extensionFor('https://cdn.example/a.m4a?x=1', 'audio/mpeg')).toBe('m4a');
    expect(extensionFor('https://cdn.example/stream', 'audio/mp4')).toBe('m4a');
    expect(extensionFor('https://cdn.example/stream', null)).toBe('mp3');
  });
});

describe('downloadEpisode', () => {
  it('saves the episode in its show’s folder and records it', async () => {
    serveAudio();
    const ref = refOf(SHOW, episode('a'));
    downloadEpisode(ref);
    await settled();

    const record = useLibrary.getState().downloads[ref.key];
    expect(record).toMatchObject({ path: '/home/user/Podcasts/The Show/Episode a.mp3', size: 11 });
    expect(fs.mkdir).toHaveBeenCalledWith('/home/user/Podcasts');
    expect(fs.mkdir).toHaveBeenCalledWith('/home/user/Podcasts/The Show');
    expect(write.mock.calls[0]?.[1]).toHaveLength(11);
  });

  it('never overwrites another file with the same name', async () => {
    serveAudio();
    disk.set('/home/user/Podcasts', 'directory');
    disk.set('/home/user/Podcasts/The Show', 'directory');
    disk.set('/home/user/Podcasts/The Show/Same.mp3', 'file');
    const ref = refOf(SHOW, episode('a', 'Same'));
    downloadEpisode(ref);
    await settled();
    expect(useLibrary.getState().downloads[ref.key]?.path).toBe(
      '/home/user/Podcasts/The Show/Same 2.mp3',
    );
  });

  it('keeps failures so they can be tried again', async () => {
    vi.mocked(fetchRemote).mockResolvedValue({
      response: new Response('gone', { status: 404 }),
      url: '',
      relayed: false,
    });
    const ref = refOf(SHOW, episode('a'));
    downloadEpisode(ref);
    await vi.waitFor(() =>
      expect(useDownloads.getState().active[ref.key]).toMatchObject({ status: 'failed' }),
    );
    expect(useDownloads.getState().active[ref.key]?.error).toMatch(/404/);

    serveAudio();
    downloadEpisode(ref);
    await settled();
    expect(useLibrary.getState().downloads[ref.key]).toBeDefined();
  });

  it('runs two at a time and stops when cancelled', async () => {
    const pending: ((value: Awaited<ReturnType<typeof fetchRemote>>) => void)[] = [];
    vi.mocked(fetchRemote).mockImplementation(
      (_url, options) =>
        new Promise((resolve, reject) => {
          pending.push(resolve);
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('', 'AbortError')),
          );
        }),
    );
    const refs = ['a', 'b', 'c'].map((id) => refOf(SHOW, episode(id)));
    refs.forEach(downloadEpisode);
    expect(fetchRemote).toHaveBeenCalledTimes(2);
    expect(useDownloads.getState().active[refs[2]!.key]?.status).toBe('queued');

    cancelDownload(refs[0]!.key);
    await vi.waitFor(() => expect(fetchRemote).toHaveBeenCalledTimes(3));
    expect(Object.keys(useDownloads.getState().active)).toEqual([refs[1]!.key, refs[2]!.key]);
  });
});

describe('managing downloads', () => {
  it('deletes the file and the record, even if the file is already gone', async () => {
    const a = refOf(SHOW, episode('a'));
    const b = refOf(SHOW, episode('b'));
    disk.set('/home/user/a.mp3', 'file');
    setDownload(a, { path: '/home/user/a.mp3', size: 1, added: 1 });
    setDownload(b, { path: '/home/user/b.mp3', size: 1, added: 1 });
    await deleteDownload(a.key);
    await deleteDownload(b.key);
    expect(disk.has('/home/user/a.mp3')).toBe(false);
    expect(useLibrary.getState().downloads).toEqual({});
  });

  it('forgets downloads whose files were removed elsewhere', async () => {
    const a = refOf(SHOW, episode('a'));
    const b = refOf(SHOW, episode('b'));
    disk.set('/home/user/a.mp3', 'file');
    setDownload(a, { path: '/home/user/a.mp3', size: 1, added: 1 });
    setDownload(b, { path: '/home/user/b.mp3', size: 1, added: 1 });
    expect(await verifyDownloads()).toBe(1);
    expect(Object.keys(useLibrary.getState().downloads)).toEqual([a.key]);
  });
});
