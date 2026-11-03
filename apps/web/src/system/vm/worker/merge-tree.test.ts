import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFakeFs } from './fake-fs.test-util';
import { fetchPackVersion, fetchTree, mergeTree, systemFolders } from './merge-tree';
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
