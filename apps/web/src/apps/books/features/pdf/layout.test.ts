import { describe, expect, it } from 'vitest';

import { buildLayout, fitScale, groupPages, PAD_TOP, rowAt, rowOfPage, type PageSize } from './layout';

const letter: PageSize = { width: 600, height: 800 };

describe('groupPages', () => {
  it('gives each page a row outside two-page mode', () => {
    expect(groupPages(3, 'continuous')).toEqual([[1], [2], [3]]);
    expect(groupPages(2, 'single')).toEqual([[1], [2]]);
  });

  it('leaves the cover alone and pairs the rest', () => {
    expect(groupPages(5, 'two')).toEqual([[1], [2, 3], [4, 5]]);
    expect(groupPages(4, 'two')).toEqual([[1], [2, 3], [4]]);
    expect(groupPages(0, 'two')).toEqual([]);
  });
});

describe('buildLayout', () => {
  it('stacks rows under the bar and centres them', () => {
    const layout = buildLayout([letter, letter], 'continuous', 0, 1, 1000);
    expect(layout.rows[0]?.top).toBe(PAD_TOP);
    expect(layout.rows[1]?.top).toBeGreaterThan(PAD_TOP + 800);
    expect(layout.rows[0]?.slots[0]?.left).toBe(200);
  });

  it('swaps a page sideways when rotated', () => {
    const slot = buildLayout([letter], 'single', 90, 1, 1000).rows[0]?.slots[0];
    expect(slot).toMatchObject({ width: 800, height: 600 });
  });

  it('keeps a page wider than the stage reachable from its left edge', () => {
    const layout = buildLayout([letter], 'continuous', 0, 2, 500);
    expect(layout.rows[0]?.slots[0]?.left).toBeGreaterThanOrEqual(0);
    expect(layout.width).toBeGreaterThan(1200);
  });
});

describe('finding rows', () => {
  const { rows } = buildLayout(Array.from({ length: 276 }, () => letter), 'continuous', 0, 1, 1000);

  it('finds the row at a scroll offset', () => {
    expect(rowAt(rows, 0)).toBe(0);
    const row = rows[100];
    expect(rowAt(rows, (row?.top ?? 0) + 5)).toBe(100);
    expect(rowAt(rows, 1e9)).toBe(275);
  });

  it('finds the row holding a page', () => {
    const two = buildLayout(Array.from({ length: 5 }, () => letter), 'two', 0, 1, 1000).rows;
    expect(rowOfPage(two, 3)).toBe(1);
    expect(rowOfPage(two, 5)).toBe(2);
  });
});

describe('fitScale', () => {
  const stage = { width: 1032, height: 912 };

  it('fits the width or the whole page', () => {
    expect(fitScale([letter], 'continuous', 0, stage, 'width')).toBeCloseTo(1000 / 600);
    expect(fitScale([letter], 'single', 0, stage, 'page')).toBeCloseTo(800 / 800);
  });

  it('allows for two pages side by side', () => {
    expect(fitScale([letter, letter, letter], 'two', 0, stage, 'width')).toBeLessThan(1000 / 600 / 1.9);
  });

  it("isn't thrown by one odd page", () => {
    const sizes = [letter, letter, letter, { width: 3000, height: 800 }, letter];
    expect(fitScale(sizes, 'continuous', 0, stage, 'width')).toBeCloseTo(1000 / 600);
  });
});
