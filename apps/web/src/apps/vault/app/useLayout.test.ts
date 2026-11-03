import { describe, expect, it } from 'vitest';

import { readLayout, withRecent } from './useLayout';

describe('readLayout', () => {
  it('falls back to the defaults for anything it doesn’t recognise', () => {
    expect(readLayout(null).leftPanel).toBe('files');
    expect(readLayout('junk').leftOpen).toBe(true);
    const odd = readLayout({ leftPanel: 'nope', rightTab: 3, expanded: 'x', leftOpen: 'yes' });
    expect(odd).toMatchObject({
      leftPanel: 'files',
      rightTab: 'backlinks',
      expanded: [],
      leftOpen: true,
    });
  });

  it('holds panel widths to their limits and ignores an unknown sort', () => {
    const layout = readLayout({ leftWidth: 9999, rightWidth: 'wide', treeSort: 'size' });
    expect(layout).toMatchObject({ leftWidth: 480, rightWidth: 272, treeSort: 'name-asc' });
    expect(readLayout({ leftWidth: 10 }).leftWidth).toBe(180);
    expect(readLayout({ treeSort: 'modified-asc' }).treeSort).toBe('modified-asc');
  });

  it('keeps what makes sense', () => {
    const layout = readLayout({
      leftOpen: false,
      leftPanel: 'tags',
      rightTab: 'outline',
      expanded: ['a', 3, 'b'],
    });
    expect(layout).toMatchObject({
      leftOpen: false,
      leftPanel: 'tags',
      rightTab: 'outline',
      expanded: ['a', 'b'],
    });
  });
});

describe('withRecent', () => {
  it('puts a note first, once', () => {
    expect(withRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
  });

  it('keeps a limited number', () => {
    const many = Array.from({ length: 40 }, (_, index) => `n${index}`);
    expect(withRecent(many, 'new')).toHaveLength(30);
  });
});
