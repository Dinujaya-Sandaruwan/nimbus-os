import { describe, expect, it } from 'vitest';

import { destPoint, flattenOutline, sectionAt, type OutlineEntry } from './dest';

describe('destPoint', () => {
  it('reads the point from each kind of destination', () => {
    expect(destPoint([{}, { name: 'XYZ' }, 10, 700, 0])).toEqual({ x: 10, y: 700 });
    expect(destPoint([{}, { name: 'FitH' }, 500])).toEqual({ x: 0, y: 500 });
    expect(destPoint([{}, { name: 'FitR' }, 10, 20, 30, 40])).toEqual({ x: 10, y: 40 });
  });

  it('has none for a whole page or an empty point', () => {
    expect(destPoint([{}, { name: 'Fit' }])).toBeNull();
    expect(destPoint([{}, { name: 'XYZ' }, null, null, null])).toBeNull();
  });
});

it('flattens an outline with its depth and skips empty titles', () => {
  const flat = flattenOutline([
    { title: 'One', dest: 'a', items: [{ title: '  Two\n here ', dest: 'b' }] },
    { title: '   ', dest: 'c' },
    { title: 'Three', dest: 'd' },
  ]);
  expect(flat.map((item) => [item.label, item.depth])).toEqual([
    ['One', 0],
    ['Two here', 1],
    ['Three', 0],
  ]);
});

it('finds the section a page is in', () => {
  const entry = (id: string, page: number | null): OutlineEntry => ({
    id,
    label: id,
    depth: 0,
    target: page === null ? null : { page, y: 0 },
  });
  const entries = [entry('a', 1), entry('broken', null), entry('b', 10)];
  expect(sectionAt(entries, 5)?.id).toBe('a');
  expect(sectionAt(entries, 10)?.id).toBe('b');
  expect(sectionAt([entry('late', 3)], 1)).toBeNull();
});
