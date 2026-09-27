import { describe, expect, it } from 'vitest';

import type { FileEntry } from '@/system/fs';

import { ChangeTracker } from './changes';
import { providerErrorCode } from './errors';

function entry(path: string, id: number): FileEntry {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return { id, name, path, type: 'file', size: 0, mode: 0o644, uid: 0, gid: 0, mtime: 0 };
}

describe('ChangeTracker', () => {
  it('reports added, deleted and replaced entries of a listed folder', async () => {
    let listing = [entry('/p/a', 1), entry('/p/b', 2), entry('/p/c', 3)];
    const tracker = new ChangeTracker(() => Promise.resolve(listing));
    tracker.listed('/p', listing);
    listing = [entry('/p/a', 1), entry('/p/c', 9), entry('/p/d', 4)];
    const changes = await tracker.resolve({ dirs: ['/p'], files: [] });
    expect(changes).toEqual([
      { kind: 'deleted', path: '/p/b' },
      { kind: 'updated', path: '/p/c' },
      { kind: 'added', path: '/p/d' },
    ]);
    // The new listing is remembered.
    expect(await tracker.resolve({ dirs: ['/p'], files: [] })).toEqual([]);
  });

  it('ignores folders it has not listed', async () => {
    const tracker = new ChangeTracker(() => Promise.resolve([entry('/q/x', 5)]));
    expect(await tracker.resolve({ dirs: ['/q'], files: [] })).toEqual([]);
  });

  it('reports a listed folder that disappeared', async () => {
    const tracker = new ChangeTracker(() => Promise.reject(new Error('gone')));
    tracker.listed('/p', [entry('/p/a', 1)]);
    expect(await tracker.resolve({ dirs: ['/p'], files: [1] })).toEqual([
      { kind: 'deleted', path: '/p' },
    ]);
  });

  it('maps changed inodes to the paths seen for them', async () => {
    const tracker = new ChangeTracker(() => Promise.resolve([]));
    tracker.seen(entry('/p/a', 7));
    tracker.seen(entry('/r/link-to-a', 7));
    expect(await tracker.resolve({ dirs: [], files: [7, 8] })).toEqual([
      { kind: 'updated', path: '/p/a' },
      { kind: 'updated', path: '/r/link-to-a' },
    ]);
  });

  it('lists root children without a double slash', async () => {
    let listing = [entry('/a', 1)];
    const tracker = new ChangeTracker(() => Promise.resolve(listing));
    tracker.listed('/', listing);
    listing = [];
    expect(await tracker.resolve({ dirs: ['/'], files: [] })).toEqual([
      { kind: 'deleted', path: '/a' },
    ]);
  });
});

describe('providerErrorCode', () => {
  it('maps errno codes and falls back to Unknown', () => {
    expect(providerErrorCode({ code: 'ENOENT' })).toBe('EntryNotFound');
    expect(providerErrorCode({ code: 'EACCES' })).toBe('NoPermissions');
    expect(providerErrorCode(new Error('x'))).toBe('Unknown');
    expect(providerErrorCode('nope')).toBe('Unknown');
  });
});
