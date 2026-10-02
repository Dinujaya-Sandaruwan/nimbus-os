import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS, parseA1, type RangeRef } from '../model/address';

import {
  addSelectionRange,
  cellSelection,
  expandForMerges,
  extendSelection,
  isSingleCell,
  isWholeColumns,
  rangeSelection,
  selectionBounds,
  stepWithin,
} from './selection';

const r = (a1: string): RangeRef => {
  const ref = parseA1(a1);
  if (!ref) throw new Error(a1);
  return { top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right };
};

describe('selection', () => {
  it('extends the active range from the anchor', () => {
    const sel = extendSelection(cellSelection(1, 1), { row: 3, col: 0 });
    expect(sel.ranges).toEqual([r('A2:B4')]);
    expect(sel.active).toEqual({ row: 1, col: 1 });
  });

  it('grows a range over the merged areas it touches', () => {
    expect(expandForMerges(r('A1:B2'), [r('B2:C3'), r('C3:D4')])).toEqual(r('A1:D4'));
  });

  it('adds ranges with Ctrl and bounds them all', () => {
    const sel = addSelectionRange(cellSelection(0, 0), r('C3:D4'));
    expect(sel.activeRange).toBe(1);
    expect(sel.active).toEqual({ row: 2, col: 2 });
    expect(selectionBounds(sel)).toEqual(r('A1:D4'));
  });

  it('counts a whole merged area as one cell', () => {
    expect(isSingleCell(rangeSelection(r('A1:B2')), [r('A1:B2')])).toBe(true);
    expect(isSingleCell(rangeSelection(r('A1:B2')))).toBe(false);
  });

  it('steps down and across a range, wrapping and going back with Shift', () => {
    let sel = rangeSelection(r('A1:B2'));
    sel = stepWithin(sel, 'down', false);
    expect(sel.active).toEqual({ row: 1, col: 0 });
    sel = stepWithin(sel, 'down', false);
    expect(sel.active).toEqual({ row: 0, col: 1 });
    sel = stepWithin(sel, 'down', true);
    expect(sel.active).toEqual({ row: 1, col: 0 });
    sel = stepWithin(rangeSelection(r('A1:B2')), 'right', true);
    expect(sel.active).toEqual({ row: 1, col: 1 });
  });

  it('steps into the next range after the last cell of one', () => {
    const sel = addSelectionRange(rangeSelection(r('A1:A2')), r('C1'));
    const next = stepWithin({ ...sel, activeRange: 0, active: { row: 1, col: 0 } }, 'down', false);
    expect(next.activeRange).toBe(1);
    expect(next.active).toEqual({ row: 0, col: 2 });
  });

  it('passes over cells hidden under a merge', () => {
    const sel = stepWithin(rangeSelection(r('A1:A3')), 'down', false, [r('A1:A2')]);
    expect(sel.active).toEqual({ row: 2, col: 0 });
  });

  it('knows whole columns', () => {
    expect(isWholeColumns({ top: 0, bottom: MAX_ROWS - 1, left: 2, right: 2 })).toBe(true);
    expect(isWholeColumns({ top: 0, bottom: 5, left: 0, right: MAX_COLS - 1 })).toBe(false);
  });
});
