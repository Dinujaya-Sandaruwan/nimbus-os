import { describe, expect, it } from 'vitest';

import { CATALOG, CATEGORIES, catalogEntry, categoryById, FEATURED } from '.';

describe('catalog', () => {
  it('lists each package once', () => {
    const names = CATALOG.map((item) => item.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('files every package under a known category, and fills every category', () => {
    for (const item of CATALOG) expect(categoryById(item.category), item.name).toBeDefined();
    for (const category of CATEGORIES) {
      expect(CATALOG.some((item) => item.category === category.id)).toBe(true);
    }
  });

  it('gives every package a title and a short summary', () => {
    for (const item of CATALOG) {
      expect(item.title, item.name).not.toBe('');
      expect(item.summary.length, item.name).toBeLessThanOrEqual(48);
      expect(item.summary, item.name).not.toMatch(/\.$/);
    }
  });

  it('features only catalogued packages', () => {
    for (const name of FEATURED) expect(catalogEntry(name), name).toBeDefined();
  });
});
