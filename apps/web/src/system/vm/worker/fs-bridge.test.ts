import { beforeEach, describe, expect, it } from 'vitest';

import { createFakeFs } from './fake-fs.test-util';
import { FsBridge, dirname, normalize } from './fs-bridge';

const root = { uid: 0, gids: [0] };
const user = { uid: 1000, gids: [1000] };
const text = (value: string) => new TextEncoder().encode(value);
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

let bridge: FsBridge;

beforeEach(() => {
  bridge = new FsBridge(createFakeFs());
  bridge.mkdir('/home', root);
  const home = bridge.mkdir('/home/user', root);
  bridge.chmod(home.path, 0o755, root);
  // Hand the home folder to the user.
  const fs = (bridge as unknown as { fs: ReturnType<typeof createFakeFs> }).fs;
  fs.GetInode(home.id).uid = 1000;
  fs.GetInode(home.id).gid = 1000;
  bridge.mkdir('/etc', root);
});

describe('paths', () => {
  it('normalises paths', () => {
    expect(normalize('/a//b/./c/../d/')).toBe('/a/b/d');
    expect(dirname('/a/b')).toBe('/a');
    expect(dirname('/a')).toBe('/');
  });
});

describe('FsBridge', () => {
  it('writes, reads and lists files', async () => {
    await bridge.write('/home/user/note.txt', text('hello'), user);
    expect(decode(await bridge.read('/home/user/note.txt', user))).toBe('hello');
    const entries = bridge.list('/home/user', user);
    expect(entries.map((e) => [e.name, e.type, e.size, e.uid])).toEqual([
      ['note.txt', 'file', 5, 1000],
    ]);
  });

  it('reads part of a file', async () => {
    await bridge.write('/home/user/abc.txt', text('abcdefgh'), user);
    const part = (offset: number, length: number) =>
      bridge.read('/home/user/abc.txt', user, { offset, length }).then(decode);
    expect(await part(2, 3)).toBe('cde');
    expect(await part(6, 10)).toBe('gh');
    expect(await part(-4, 2)).toBe('ab');
    expect(await part(20, 5)).toBe('');
  });

  it('overwrites files in place', async () => {
    const first = await bridge.write('/home/user/a.txt', text('long content'), user);
    const second = await bridge.write('/home/user/a.txt', text('short'), user);
    expect(second.id).toBe(first.id);
    expect(decode(await bridge.read('/home/user/a.txt', user))).toBe('short');
  });

  it('enforces write permissions for regular users', async () => {
    await expect(bridge.write('/etc/passwd', text('x'), user)).rejects.toMatchObject({
      code: 'EACCES',
    });
    expect(() => bridge.mkdir('/etc/new', user)).toThrow(/permission/);
    await expect(bridge.write('/etc/ok', text('x'), root)).resolves.toMatchObject({ name: 'ok' });
  });

  it('follows symlinks while resolving paths', async () => {
    const fs = (bridge as unknown as { fs: ReturnType<typeof createFakeFs> }).fs;
    const home = bridge.stat('/home')!;
    fs.CreateSymlink('me', home.id, 'user');
    await bridge.write('/home/me/file', text('via link'), user);
    expect(decode(await bridge.read('/home/user/file', user))).toBe('via link');
    expect(bridge.stat('/home/me')).toMatchObject({
      type: 'symlink',
      target: 'user',
      targetType: 'directory',
    });
  });

  it('renames, copies and removes folder trees', async () => {
    bridge.mkdir('/home/user/project', user);
    await bridge.write('/home/user/project/readme.md', text('# hi'), user);
    await bridge.copy('/home/user/project', '/home/user/backup', user);
    await bridge.rename('/home/user/project', '/home/user/renamed', user);
    expect(
      bridge
        .list('/home/user', user)
        .map((e) => e.name)
        .sort(),
    ).toEqual(['backup', 'renamed']);
    expect(decode(await bridge.read('/home/user/backup/readme.md', user))).toBe('# hi');
    await bridge.remove('/home/user/renamed', user);
    expect(bridge.stat('/home/user/renamed')).toBeNull();
  });

  it('refuses to move a folder into itself or over an existing name', async () => {
    bridge.mkdir('/home/user/a', user);
    bridge.mkdir('/home/user/b', user);
    await expect(bridge.rename('/home/user/a', '/home/user/a/inner', user)).rejects.toMatchObject({
      code: 'EINVAL',
    });
    await expect(bridge.rename('/home/user/a', '/home/user/b', user)).rejects.toMatchObject({
      code: 'EEXIST',
    });
  });

  it('finds files by name', async () => {
    bridge.mkdir('/home/user/docs', user);
    await bridge.write('/home/user/docs/Holiday Photos.txt', text(''), user);
    await bridge.write('/home/user/docs/.hidden-photos', text(''), user);
    const found = bridge.search('photos', ['/home/user'], user);
    expect(found.map((f) => f.path)).toEqual(['/home/user/docs/Holiday Photos.txt']);
  });

  it('leaves what is inside hidden folders out of a search, such as covers of books', async () => {
    bridge.mkdir('/home/user/Books', user);
    bridge.mkdir('/home/user/Books/.covers', user);
    await bridge.write('/home/user/Books/Quiet Rivers.epub', text(''), user);
    await bridge.write('/home/user/Books/.covers/Quiet Rivers.epub.webp', text(''), user);
    const found = bridge.search('rivers', ['/home/user'], user);
    expect(found.map((f) => f.path)).toEqual(['/home/user/Books/Quiet Rivers.epub']);
  });

  describe('inside a folder only root may open', () => {
    beforeEach(async () => {
      bridge.mkdir('/home/user/Private', user);
      bridge.mkdir('/home/user/Private/Deep', user);
      await bridge.write('/home/user/Private/Deep/secret plan.txt', text('plan'), user);
      const fs = (bridge as unknown as { fs: ReturnType<typeof createFakeFs> }).fs;
      const inode = fs.GetInode(bridge.list('/home/user', user)[0]?.id ?? -1);
      inode.uid = 0;
      inode.gid = 0;
      inode.mode = (inode.mode & ~0o777) | 0o700;
    });

    const denied = { code: 'EACCES' };

    it('turns away reading and listing, even by a full path', async () => {
      expect(() => bridge.list('/home/user/Private', user)).toThrow();
      expect(() => bridge.list('/home/user/Private/Deep', user)).toThrow();
      await expect(
        bridge.read('/home/user/Private/Deep/secret plan.txt', user),
      ).rejects.toMatchObject(denied);
    });

    it('turns away changes to what is inside', async () => {
      const inside = '/home/user/Private/Deep/secret plan.txt';
      await expect(bridge.write(inside, text('x'), user)).rejects.toMatchObject(denied);
      await expect(bridge.remove(inside, user)).rejects.toMatchObject(denied);
      await expect(bridge.rename(inside, '/home/user/out.txt', user)).rejects.toMatchObject(denied);
      await expect(bridge.copy(inside, '/home/user/out.txt', user)).rejects.toMatchObject(denied);
      expect(() => bridge.mkdir('/home/user/Private/Deep/new', user)).toThrow();
    });

    it('finds nothing inside by searching, but root still can', () => {
      expect(bridge.search('plan', ['/home/user'], user)).toEqual([]);
      expect(bridge.search('plan', ['/home/user'], root)).toHaveLength(1);
    });
  });

  describe('films stored in pieces', () => {
    const GB = 1024 * 1024 * 1024;

    /** Puts a film in the user's home folder the way a pack does. */
    function addFilm(mode = 0o100644): void {
      const fs = (bridge as unknown as { fs: ReturnType<typeof createFakeFs> }).fs;
      const home = bridge.list('/home', root).find((entry) => entry.name === 'user');
      fs.LoadRecursive(
        ['film.mkv', 3 * GB, 1, mode, 1000, 1000, '../videos/abc.mkv'],
        home?.id ?? 0,
      );
    }

    it('says where a browser can play one from', () => {
      addFilm();
      expect(bridge.streamUrl('/home/user/film.mkv', user)).toBe(
        'http://host/images/videos/abc.mkv',
      );
    });

    it('has no such address for an ordinary file', async () => {
      await bridge.write('/home/user/note.txt', text('hello'), user);
      expect(bridge.streamUrl('/home/user/note.txt', user)).toBeNull();
    });

    it('gives no address to someone who may not read it', () => {
      addFilm(0o100600);
      expect(bridge.streamUrl('/home/user/film.mkv', { uid: 1001, gids: [1001] })).toBeNull();
    });

    it('refuses to read a whole one into memory', async () => {
      addFilm();
      await expect(bridge.read('/home/user/film.mkv', user)).rejects.toThrow('too big');
    });

    it('copies one without reading it', async () => {
      addFilm();
      const copy = await bridge.copy('/home/user/film.mkv', '/home/user/again.mkv', user);
      expect(copy.size).toBe(3 * GB);
      expect(bridge.streamUrl('/home/user/again.mkv', user)).toBe(
        'http://host/images/videos/abc.mkv',
      );
    });
  });
});
