import { describe, expect, it } from 'vitest';

import type { PivotCache } from '../../shared/model/pivot';
import { cellError } from '../../shared/model/values';
import { compareItems, fieldItems, fieldKind, isDateFormat, itemIn } from './items';

function cache(records: PivotCache['records'], numFmt?: string): PivotCache {
  return {
    id: 1,
    source: { type: 'table', name: 'T' },
    fields: [numFmt ? { name: 'A', numFmt } : { name: 'A' }],
    records,
    refreshOnLoad: false,
  };
}

describe('pivot items', () => {
  it('treats text differing only in case as one item, keeping the first', () => {
    const { items, ofRecord } = fieldItems(cache([['East'], ['east'], ['West'], [null]]), 0);
    expect(items.map((item) => item.label)).toEqual(['East', 'West', '(blank)']);
    expect([...ofRecord]).toEqual([0, 0, 1, 2]);
    expect(itemIn(['EAST'], 'east')).toBe(true);
  });

  it('labels numbers in the field’s format', () => {
    const { items } = fieldItems(cache([[45292]], 'm/d/yyyy'), 0);
    expect(items[0]).toMatchObject({ value: 45292, label: '1/1/2024' });
  });

  it('sorts numbers, text, logicals and errors, with blanks last', () => {
    const { items } = fieldItems(
      cache([[null], [true], ['b'], [cellError('#N/A')], [2], ['A']]),
      0,
    );
    const sorted = [...items].sort(compareItems).map((item) => item.label);
    expect(sorted).toEqual(['2', 'A', 'b', 'TRUE', '#N/A', '(blank)']);
  });

  it('tells dates, numbers and text apart', () => {
    expect(isDateFormat('m/d/yyyy')).toBe(true);
    expect(isDateFormat('"Day" 0')).toBe(false);
    expect(isDateFormat('[Red]0.00')).toBe(false);
    expect(fieldKind(cache([[1], [null]]), 0)).toBe('number');
    expect(fieldKind(cache([[1]], 'mmm-yy'), 0)).toBe('date');
    expect(fieldKind(cache([[1], ['x']]), 0)).toBe('mixed');
    expect(fieldKind(cache([[null]]), 0)).toBe('blank');
  });
});
