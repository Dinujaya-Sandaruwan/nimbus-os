import { describe, expect, it } from 'vitest';

import type { IoEntry } from '../../shared/types';

import { crumbsOf, folderName, subfolders } from './folders';

const entry = (
  name: string,
  type: IoEntry['type'],
  targetType?: IoEntry['targetType'],
): IoEntry => ({
  id: 1,
  name,
  path: `/here/${name}`,
  type,
  size: 0,
  mtime: 0,
  targetType,
});

describe('subfolders', () => {
  it('offers folders and links to folders, in name order, leaving out hidden ones', () => {
    const found = subfolders([
      entry('Zebra', 'directory'),
      entry('note.md', 'file'),
      entry('.obsidian', 'directory'),
      entry('link', 'symlink', 'directory'),
      entry('filelink', 'symlink', 'file'),
      entry('Term 10', 'directory'),
      entry('Term 2', 'directory'),
    ]);
    expect(found.map((folder) => folder.name)).toEqual(['link', 'Term 2', 'Term 10', 'Zebra']);
  });
});

describe('crumbsOf', () => {
  it('starts at Home for a folder inside it', () => {
    expect(crumbsOf('/home/ann/Documents/Plans', '/home/ann')).toEqual([
      { label: 'Home', path: '/home/ann' },
      { label: 'Documents', path: '/home/ann/Documents' },
      { label: 'Plans', path: '/home/ann/Documents/Plans' },
    ]);
  });

  it('starts at the disk for a folder outside it', () => {
    expect(crumbsOf('/tmp/x', '/home/ann')).toEqual([
      { label: 'Pepol Disk', path: '/' },
      { label: 'tmp', path: '/tmp' },
      { label: 'x', path: '/tmp/x' },
    ]);
    expect(crumbsOf('/', '/home/ann')).toEqual([{ label: 'Pepol Disk', path: '/' }]);
  });
});

describe('folderName', () => {
  it('has a name for the top of the disk', () => {
    expect(folderName('/')).toBe('Pepol Disk');
    expect(folderName('/a/Plans')).toBe('Plans');
  });
});
