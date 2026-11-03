import { describe, expect, it } from 'vitest';

import type { FileEntry } from '@/system/fs';

import { gridColumns, isShelf } from './shelf';

function file(name: string): FileEntry {
  return { name, path: `/home/ana/Books/${name}`, type: 'file', mode: 0o644 } as FileEntry;
}

describe('isShelf', () => {
  it('is a shelf when at least half of the folder is books', () => {
    expect(isShelf([file('a.epub'), file('b.pdf'), file('notes.txt')])).toBe(true);
    expect(isShelf([file('a.epub'), file('notes.txt')])).toBe(true);
  });

  it('is not one for a few books among other things, or an empty folder', () => {
    expect(isShelf([file('a.epub'), file('b.txt'), file('c.txt')])).toBe(false);
    expect(isShelf([])).toBe(false);
  });
});

describe('gridColumns', () => {
  function container(columns: string, width = 0): HTMLElement {
    const outer = document.createElement('div');
    Object.defineProperty(outer, 'clientWidth', { value: width });
    const grid = document.createElement('div');
    grid.setAttribute('role', 'listbox');
    grid.style.gridTemplateColumns = columns;
    outer.append(grid);
    document.body.append(outer);
    return outer;
  }

  it('counts the columns the browser laid out', () => {
    expect(gridColumns(container('124px 124px 124px'))).toBe(3);
  });

  it('estimates from the width when there is no layout to ask', () => {
    expect(gridColumns(container('', 520))).toBe(5);
    expect(gridColumns(null)).toBe(5);
  });
});
