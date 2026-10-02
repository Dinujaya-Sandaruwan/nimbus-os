import { describe, expect, it } from 'vitest';

import { anchorRect, columnLeft, pointAnchor, rectAnchor, rowTop } from './anchor';
import { createSheet } from './sheet';

function sheet() {
  const result = createSheet(1, 'Sheet1');
  result.colWidths.set(1, 100);
  result.hiddenCols.add(3);
  result.rowHeights.set(0, 40);
  result.hiddenRows.add(2);
  return result;
}

describe('anchors', () => {
  it('measure rows and columns from the sheet’s top-left', () => {
    const s = sheet();
    expect(columnLeft(s, 0)).toBe(0);
    expect(columnLeft(s, 2)).toBe(164);
    expect(columnLeft(s, 4)).toBe(228);
    expect(columnLeft(s, 5)).toBe(292);
    expect(rowTop(s, 1)).toBe(40);
    expect(rowTop(s, 4)).toBe(80);
  });

  it('turn a corner in a cell into sheet pixels and back', () => {
    const s = sheet();
    const anchor = {
      from: { row: 1, col: 1, rowOffset: 5, colOffset: 10 },
      to: { row: 5, col: 4, rowOffset: 0, colOffset: 32 },
    };
    expect(anchorRect(s, anchor)).toEqual({ x: 74, y: 45, width: 186, height: 55 });
    expect(rectAnchor(s, anchorRect(s, anchor))).toEqual(anchor);
  });

  it('stop offsets at the edge of their cell', () => {
    const s = sheet();
    const rect = anchorRect(s, {
      from: { row: 0, col: 0, rowOffset: 500, colOffset: 500 },
      to: { row: 1, col: 1, rowOffset: 0, colOffset: 0 },
    });
    expect(rect).toEqual({ x: 64, y: 40, width: 0, height: 0 });
  });

  it('skip hidden rows and columns when locating a point', () => {
    const s = sheet();
    expect(pointAnchor(s, 228, 60)).toEqual({ row: 3, col: 4, rowOffset: 0, colOffset: 0 });
    expect(pointAnchor(s, -5, -5)).toEqual({ row: 0, col: 0, rowOffset: 0, colOffset: 0 });
  });

  it('keep how the object moves with cells', () => {
    const s = sheet();
    expect(rectAnchor(s, { x: 0, y: 0, width: 10, height: 10 }, 'oneCell').editAs).toBe('oneCell');
    expect(rectAnchor(s, { x: 0, y: 0, width: 10, height: 10 }, 'twoCell').editAs).toBeUndefined();
  });
});
