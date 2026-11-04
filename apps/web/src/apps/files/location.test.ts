import { describe, expect, it } from 'vitest';

import { whereIn } from './location';

describe('whereIn', () => {
  it('tells a result deeper down by its path from the searched folder', () => {
    expect(whereIn('/home/me/Code/app/src/index.ts', '/home/me/Code')).toBe('app/src');
    expect(whereIn('/home/me/Code/app/index.ts', '/home/me/Code')).toBe('app');
  });

  it('names the searched folder for a result directly in it', () => {
    expect(whereIn('/home/me/Code/index.ts', '/home/me/Code')).toBe('Code');
  });

  it('copes with searching from the top', () => {
    expect(whereIn('/etc/hosts', '/')).toBe('etc');
    expect(whereIn('/hosts', '/')).toBe('/');
  });

  it('gives the full folder for a result from somewhere else', () => {
    expect(whereIn('/mnt/share/a.txt', '/home/me')).toBe('/mnt/share');
  });
});
