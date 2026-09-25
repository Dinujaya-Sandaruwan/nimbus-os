import { describe, expect, it } from 'vitest';

import type { FileEntry } from '@/system/fs';

import { sortEntries } from './sort';

const entry = (name: string, type: FileEntry['type'], size = 0, mtime = 0): FileEntry => ({
  id: 0,
  name,
  path: `/${name}`,
  type,
  size,
  mode: type === 'directory' ? 0o40755 : 0o100644,
  uid: 0,
  gid: 0,
  mtime,
});

describe('sortEntries', () => {
  const entries = [
    entry('file10.txt', 'file', 5, 3),
    entry('Beta', 'directory', 0, 1),
    entry('file2.txt', 'file', 50, 2),
    entry('alpha', 'directory', 0, 4),
  ];

  it('puts folders first and sorts names naturally', () => {
    expect(sortEntries(entries, { key: 'name', direction: 1 }).map((e) => e.name)).toEqual([
      'alpha',
      'Beta',
      'file2.txt',
      'file10.txt',
    ]);
  });

  it('sorts by size in either direction', () => {
    expect(
      sortEntries(entries, { key: 'size', direction: -1 })
        .map((e) => e.name)
        .slice(2),
    ).toEqual(['file10.txt', 'file2.txt'].reverse());
  });
});
