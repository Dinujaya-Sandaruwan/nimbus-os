import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeFs } from './fake-fs.test-util';
import {
  ensureHomeFolder,
  fetchPackVersion,
  fetchTree,
  installPack,
  mergeTree,
  systemFolders,
} from './merge-tree';
import type { V86TreeNode } from './v86-internals';

const dir = (name: string, children: V86TreeNode[]): V86TreeNode => [
  name,
  0,
  1000,
  0o040755,
  1000,
  1000,
  children,
];
const file = (name: string, size = 3): V86TreeNode => [
  name,
  size,
  1000,
  0o100644,
  1000,
  1000,
  `../projects/${name}.bin.zst`,
];
const link = (name: string, target: string): V86TreeNode => [
  name,
  target.length,
  1000,
  0o120777,
  1000,
  1000,
  target,
];

describe('mergeTree', () => {
  it('adds a whole tree that is missing, with owners and modes', () => {
    const fs = createFakeFs();
    const added = mergeTree(fs, 0, [dir('C', [file('main.c'), link('latest', 'main.c')])]);
    expect(added).toBe(1);
    const c = fs.GetInode(fs.GetInode(0).direntries.get('C') ?? -1);
    expect(c.uid).toBe(1000);
    expect([...c.direntries.keys()]).toEqual(expect.arrayContaining(['main.c', 'latest']));
    expect(fs.GetInode(c.direntries.get('latest') ?? -1).symlink).toBe('main.c');
  });

  it('leaves files that exist alone, and fills in what is missing beside them', async () => {
    const fs = createFakeFs();
    const home = fs.CreateDirectory('C', 0);
    const mine = await fs.CreateBinaryFile('main.c', home, new Uint8Array([1, 2]));
    const added = mergeTree(fs, 0, [dir('C', [file('main.c', 99), file('other.c')])]);
    expect(added).toBe(1);
    expect(fs.GetInode(mine).size).toBe(2);
    expect(fs.GetInode(home).direntries.get('main.c')).toBe(mine);
    expect(fs.GetInode(home).direntries.has('other.c')).toBe(true);
  });

  it("doesn't replace a file with a folder of the same name", async () => {
    const fs = createFakeFs();
    const mine = await fs.CreateBinaryFile('notes', 0, new Uint8Array([1]));
    expect(mergeTree(fs, 0, [dir('notes', [file('a')])])).toBe(0);
    expect(fs.GetInode(0).direntries.get('notes')).toBe(mine);
  });

  it('counts the bytes it adds as used, once', () => {
    const fs = createFakeFs();
    const tree = [dir('C', [file('a', 10), dir('src', [file('b', 5)]), link('l', 'a')])];
    mergeTree(fs, 0, tree);
    expect(fs.used_size).toBe(15);
    mergeTree(fs, 0, tree);
    expect(fs.used_size).toBe(15);
  });
});

describe('systemFolders', () => {
  it('keeps what packages install and never the home folder', () => {
    const names = systemFolders([dir('usr', []), dir('home', []), dir('tmp', []), dir('etc', [])]);
    expect(names.map((node) => node[0])).toEqual(['usr', 'etc']);
  });
});

describe('fetching', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const serve = (body: BodyInit, status = 200) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(body, { status }))),
    );
  };

  it('reads a tree whether or not it is still gzipped', async () => {
    const json = JSON.stringify({ fsroot: [file('a')] });
    serve(json);
    await expect(fetchTree('/index.json.gz')).resolves.toEqual([file('a')]);

    const zipped = new Response(json).body?.pipeThrough(new CompressionStream('gzip'));
    serve(await new Response(zipped).arrayBuffer());
    await expect(fetchTree('/index.json.gz')).resolves.toEqual([file('a')]);
  });

  it('says plainly when a tree cannot be loaded', async () => {
    serve('nope', 404);
    await expect(fetchTree('/index.json.gz')).rejects.toThrow('404');
  });

  it('takes a version only when it looks like one', async () => {
    serve('0123456789abcdef\n');
    await expect(fetchPackVersion('/version.txt')).resolves.toBe('0123456789abcdef');
    serve('<!doctype html><html></html>');
    await expect(fetchPackVersion('/version.txt')).resolves.toBeNull();
    serve('', 404);
    await expect(fetchPackVersion('/version.txt')).resolves.toBeNull();
  });
});

describe('installPack', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const BASE = 'http://nimbus.test/images/some-pack/';
  const VERSION = '0123456789abcdef';

  /** A machine with a home folder, and a server with this pack, or without any. */
  const setUp = (published: V86TreeNode[] | null) => {
    const base = createFakeFs();
    const homeId = base.CreateDirectory('ana', 0);
    const fs = {
      ...base,
      SearchPath: () => ({ id: homeId, parentid: 0, name: 'ana', forward_path: null }),
    };
    const fetched: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        fetched.push(url);
        if (!published) return Promise.resolve(new Response('', { status: 404 }));
        return Promise.resolve(
          new Response(
            url.endsWith('version.txt') ? VERSION : JSON.stringify({ fsroot: published }),
          ),
        );
      }),
    );
    const target = { base: BASE, home: '/home/ana', folder: 'Shelf', installed: '' };
    return { fs, homeId, fetched, target };
  };

  it('swaps a folder the pack owns, and only that one, for a newer version', async () => {
    const owned = (...names: string[]): V86TreeNode => [
      '.meta',
      0,
      0,
      0o040755,
      0,
      0,
      names.map((name) => file(name)),
    ];
    const { fs, homeId, target } = setUp([owned('new.jpg'), file('film')]);
    mergeTree(fs, homeId, [
      ['Shelf', 0, 0, 0o040755, 0, 0, [owned('old.jpg'), file('mine'), file('film')]],
    ]);
    const before = fs.used_size;

    await installPack(fs, { ...target, replace: ['.meta'] });

    const shelf = fs.GetInode(fs.GetInode(homeId).direntries.get('Shelf') ?? -1);
    const meta = fs.GetInode(shelf.direntries.get('.meta') ?? -1);
    expect(meta.direntries.has('new.jpg')).toBe(true);
    expect(meta.direntries.has('old.jpg')).toBe(false);
    expect(shelf.direntries.has('mine')).toBe(true);
    expect(fs.used_size).toBe(before);
  });

  it('leaves a folder to replace alone when the pack has none of that name', async () => {
    const { fs, homeId, target } = setUp([file('film')]);
    mergeTree(fs, homeId, [
      ['Shelf', 0, 0, 0o040755, 0, 0, [['.meta', 0, 0, 0o040755, 0, 0, [file('old.jpg')]]]],
    ]);

    await installPack(fs, { ...target, replace: ['.meta'] });

    const shelf = fs.GetInode(fs.GetInode(homeId).direntries.get('Shelf') ?? -1);
    const meta = fs.GetInode(shelf.direntries.get('.meta') ?? -1);
    expect(meta.direntries.has('old.jpg')).toBe(true);
  });

  it('merges the pack into its folder and answers with the version', async () => {
    const { fs, homeId, fetched, target } = setUp([file('one')]);
    await expect(installPack(fs, target)).resolves.toBe(VERSION);
    expect(fetched).toEqual([`${BASE}version.txt`, `${BASE}index.json.gz?v=${VERSION}`]);
    const shelf = fs.GetInode(fs.GetInode(homeId).direntries.get('Shelf') ?? -1);
    expect(shelf.direntries.has('one')).toBe(true);
  });

  it('does nothing when this version is already in', async () => {
    const { fs, homeId, fetched, target } = setUp([file('one')]);
    await expect(installPack(fs, { ...target, installed: VERSION })).resolves.toBeNull();
    expect(fetched).toHaveLength(1);
    expect(fs.GetInode(homeId).direntries.has('Shelf')).toBe(false);
  });

  it('does nothing, and no harm, on a deployment without the pack', async () => {
    const { fs, homeId, target } = setUp(null);
    await expect(installPack(fs, target)).resolves.toBeNull();
    expect(fs.GetInode(homeId).direntries.has('Shelf')).toBe(false);
  });

  it('makes a missing folder just once, and leaves it alone after', () => {
    const { fs, homeId } = setUp(null);
    expect(ensureHomeFolder(fs, '/home/ana', 'Shelf')).toBe(true);
    const shelf = fs.GetInode(homeId).direntries.get('Shelf');
    expect(ensureHomeFolder(fs, '/home/ana', 'Shelf')).toBe(false);
    expect(fs.GetInode(homeId).direntries.get('Shelf')).toBe(shelf);
  });

  it('keeps what the owner already has in the folder', async () => {
    const { fs, homeId, target } = setUp([file('mine', 99), file('new')]);
    const shelfId = fs.CreateDirectory('Shelf', homeId);
    const mine = await fs.CreateBinaryFile('mine', shelfId, new Uint8Array([1, 2]));
    await installPack(fs, target);
    const shelf = fs.GetInode(shelfId);
    expect(shelf.direntries.get('mine')).toBe(mine);
    expect(fs.GetInode(mine).size).toBe(2);
    expect(shelf.direntries.has('new')).toBe(true);
  });
});
