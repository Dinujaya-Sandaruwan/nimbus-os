import { describe, expect, it } from 'vitest';

import { basename, dirname, displayPath, extension, join, uniqueName } from './paths';

describe('paths', () => {
  it('splits and joins', () => {
    expect(join('/home/user', '../other', 'x')).toBe('/home/other/x');
    expect(dirname('/home/user/file.txt')).toBe('/home/user');
    expect(basename('/home/user/file.txt')).toBe('file.txt');
    expect(extension('archive.tar.GZ')).toBe('gz');
    expect(extension('.bashrc')).toBe('');
  });

  it('finds unique names', () => {
    expect(uniqueName('untitled folder', ['untitled folder'])).toBe('untitled folder 2');
    expect(uniqueName('photo.png', ['photo copy.png'], ' copy')).toBe('photo copy 2.png');
    expect(uniqueName('free.txt', [])).toBe('free.txt');
  });

  it('abbreviates the home folder', () => {
    expect(displayPath('/home/user/Documents', '/home/user')).toBe('~/Documents');
    expect(displayPath('/etc', '/home/user')).toBe('/etc');
  });
});
