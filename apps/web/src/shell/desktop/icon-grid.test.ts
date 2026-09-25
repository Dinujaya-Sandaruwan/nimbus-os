import { describe, expect, it } from 'vitest';

import { arrange, cellAt, cellOrigin, gridSize, pinLayout, shiftCells } from './icon-grid';

const area = { x: 0, y: 28, width: 1000, height: 600 };

describe('icon grid', () => {
  it('fits whole cells inside the margins', () => {
    expect(gridSize(area)).toEqual({ cols: 10, rows: 5 });
  });

  it('maps cells to points and back', () => {
    const size = gridSize(area);
    const origin = cellOrigin({ col: 2, row: 3 }, area);
    expect(origin).toEqual({ x: 1000 - 12 - 3 * 96, y: 28 + 12 + 300 });
    expect(cellAt({ x: origin.x + 10, y: origin.y + 10 }, area, size)).toEqual({ col: 2, row: 3 });
  });

  it('clamps points outside the grid', () => {
    const size = gridSize(area);
    expect(cellAt({ x: -50, y: 5000 }, area, size)).toEqual({ col: 9, row: 4 });
  });

  it('fills columns from the top-right corner', () => {
    const cells = arrange(['a', 'b', 'c'], {}, { cols: 3, rows: 2 });
    expect([...cells.values()]).toEqual([
      { col: 0, row: 0 },
      { col: 0, row: 1 },
      { col: 1, row: 0 },
    ]);
  });

  it('keeps remembered cells and fills around them', () => {
    const cells = arrange(['a', 'b'], { b: { col: 0, row: 0 } }, { cols: 3, rows: 2 });
    expect(cells.get('b')).toEqual({ col: 0, row: 0 });
    expect(cells.get('a')).toEqual({ col: 0, row: 1 });
  });

  it('re-places icons whose cell is off screen or already taken', () => {
    const cells = arrange(
      ['a', 'b', 'c'],
      { a: { col: 0, row: 0 }, b: { col: 0, row: 0 }, c: { col: 9, row: 9 } },
      { cols: 2, rows: 2 },
    );
    expect(cells.get('a')).toEqual({ col: 0, row: 0 });
    expect(cells.get('b')).toEqual({ col: 0, row: 1 });
    expect(cells.get('c')).toEqual({ col: 1, row: 0 });
  });

  it('shifts groups without leaving the grid', () => {
    const moved = shiftCells(
      new Map([
        ['a', { col: 0, row: 0 }],
        ['b', { col: 1, row: 1 }],
      ]),
      { col: 1, row: -1 },
      { cols: 2, rows: 2 },
    );
    expect(moved.get('a')).toEqual({ col: 1, row: 0 });
    expect(moved.get('b')).toEqual({ col: 1, row: 0 });
  });

  it('keeps other icons in place when one moves', () => {
    const size = { cols: 3, rows: 3 };
    const current = arrange(['a', 'b', 'c'], {}, size);
    const pinned = pinLayout(current, new Map([['a', { col: 2, row: 0 }]]));
    const next = arrange(['a', 'b', 'c'], pinned, size);
    expect(next.get('a')).toEqual({ col: 2, row: 0 });
    expect(next.get('b')).toEqual(current.get('b'));
    expect(next.get('c')).toEqual(current.get('c'));
  });

  it('bumps an icon that another lands on', () => {
    const size = { cols: 3, rows: 3 };
    const current = arrange(['a', 'b'], {}, size);
    const pinned = pinLayout(current, new Map([['a', { col: 0, row: 1 }]]));
    expect(pinned.b).toBeUndefined();
    const next = arrange(['a', 'b'], pinned, size);
    expect(next.get('a')).toEqual({ col: 0, row: 1 });
    expect(next.get('b')).toEqual({ col: 0, row: 0 });
  });
});
