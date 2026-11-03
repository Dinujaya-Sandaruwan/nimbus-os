import { describe, expect, it } from 'vitest';

import type { FileEntry } from '@/system/fs';

import { completeTo, crumbs, matchFolders, resolveTyped, suggestionQuery } from './pathInput';

const HOME = '/home/ana';
const TRASH = '/home/ana/.local/share/Trash/files';

const folder = (name: string): FileEntry =>
  ({ name, path: `/x/${name}`, type: 'directory' }) as FileEntry;
const file = (name: string): FileEntry => ({ name, path: `/x/${name}`, type: 'file' }) as FileEntry;

describe('the crumbs', () => {
  it('start from Home inside the home folder', () => {
    expect(crumbs('/home/ana/Documents/Notes', HOME, TRASH)).toEqual([
      { label: 'Home', path: HOME, root: 'home' },
      { label: 'Documents', path: '/home/ana/Documents' },
      { label: 'Notes', path: '/home/ana/Documents/Notes' },
    ]);
  });

  it('start from the disk elsewhere', () => {
    expect(crumbs('/usr/share', HOME, TRASH)).toEqual([
      { label: 'Pepol Disk', path: '/', root: 'disk' },
      { label: 'usr', path: '/usr' },
      { label: 'share', path: '/usr/share' },
    ]);
    expect(crumbs('/', HOME, TRASH)).toEqual([{ label: 'Pepol Disk', path: '/', root: 'disk' }]);
  });

  it("don't mistake a folder that only starts like home for home", () => {
    expect(crumbs('/home/anabel', HOME, TRASH)[0]?.root).toBe('disk');
  });

  it('call the Trash by its name, not by the folders it lives in', () => {
    expect(crumbs(`${TRASH}/old`, HOME, TRASH)).toEqual([
      { label: 'Trash', path: TRASH, root: 'trash' },
      { label: 'old', path: `${TRASH}/old` },
    ]);
  });
});

describe('typed paths', () => {
  it.each([
    ['~', HOME],
    ['~/', HOME],
    ['~/Books', '/home/ana/Books'],
    ['~/Books/', '/home/ana/Books'],
    ['/usr/share/', '/usr/share'],
    ['Sub', '/home/ana/Docs/Sub'],
    ['../Books', '/home/ana/Books'],
    ['  ~/Books  ', '/home/ana/Books'],
  ])('%s means %s', (typed, path) => {
    expect(resolveTyped(typed, '/home/ana/Docs', HOME)).toBe(path);
  });

  it('means nothing when nothing was typed', () => {
    expect(resolveTyped('   ', '/x', HOME)).toBeNull();
  });
});

describe('suggestions', () => {
  it('look in the folder before the last slash', () => {
    expect(suggestionQuery('~/Doc', '/x', HOME)).toEqual({ dir: HOME, prefix: 'Doc' });
    expect(suggestionQuery('~/Documents/', '/x', HOME)).toEqual({
      dir: '/home/ana/Documents',
      prefix: '',
    });
    expect(suggestionQuery('/us', '/x', HOME)).toEqual({ dir: '/', prefix: 'us' });
    expect(suggestionQuery('Su', '/x', HOME)).toEqual({ dir: '/x', prefix: 'Su' });
    expect(suggestionQuery('~', '/x', HOME)).toEqual({ dir: HOME, prefix: '' });
  });

  it('are folders only, best match first', () => {
    const entries = [
      folder('My Books'),
      file('Books.txt'),
      folder('books'),
      folder('Archive'),
      folder('Books 2'),
    ];
    expect(matchFolders(entries, 'boo').map((e) => e.name)).toEqual([
      'books',
      'Books 2',
      'My Books',
    ]);
  });

  it('keep hidden folders out until a dot is typed', () => {
    const entries = [folder('.config'), folder('Code')];
    expect(matchFolders(entries, '').map((e) => e.name)).toEqual(['Code']);
    expect(matchFolders(entries, '.').map((e) => e.name)).toEqual(['.config']);
  });

  it('count a link to a folder as a folder', () => {
    const link = { name: 'Link', type: 'symlink', targetType: 'directory' } as FileEntry;
    expect(matchFolders([link], '')).toEqual([link]);
  });

  it('stop at the limit', () => {
    const many = Array.from({ length: 20 }, (_, i) => folder(`F${i}`));
    expect(matchFolders(many, '')).toHaveLength(8);
  });

  it('complete the name and keep how the path was written', () => {
    expect(completeTo('~/Doc', 'Documents')).toBe('~/Documents/');
    expect(completeTo('~', 'Documents')).toBe('~/Documents/');
    expect(completeTo('Su', 'Sub')).toBe('Sub/');
    expect(completeTo('/usr/sh', 'share')).toBe('/usr/share/');
  });
});
