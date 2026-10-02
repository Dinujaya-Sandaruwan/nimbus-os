import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS } from './address';
import {
  dataEdge,
  forEachCellIn,
  getCell,
  getValue,
  isEmptyCell,
  putCell,
  removeCell,
  rowCells,
  rowsIn,
  usedRange,
} from './cells';
import { createSheet } from './sheet';

function sheetWith(cells: [row: number, col: number, value: number | string | null][]) {
  const sheet = createSheet(1, 'Sheet1');
  for (const [row, col, value] of cells) putCell(sheet, row, col, { value });
  return sheet;
}

describe('sparse cells', () => {
  it('stores and removes cells by row and column', () => {
    const sheet = sheetWith([[5, 2, 7]]);
    expect(getValue(sheet, 5, 2)).toBe(7);
    expect(getValue(sheet, 5, 3)).toBeNull();
    expect(getCell(sheet, 0, 0)).toBeUndefined();
    removeCell(sheet, 5, 2);
    expect(sheet.cells.size).toBe(0);
  });

  it('tells cells worth keeping from empty ones', () => {
    expect(isEmptyCell({ value: null })).toBe(true);
    expect(isEmptyCell({ value: null, style: 0 })).toBe(true);
    expect(isEmptyCell({ value: null, style: 2 })).toBe(false);
    expect(isEmptyCell({ value: '' })).toBe(false);
  });

  it('visits only stored cells in a range, even a whole column', () => {
    const sheet = sheetWith([
      [0, 0, 1],
      [MAX_ROWS - 1, 0, 2],
      [3, 1, 3],
      [7, 0, 4],
    ]);
    const seen: number[] = [];
    forEachCellIn(sheet, { top: 0, left: 0, bottom: MAX_ROWS - 1, right: 0 }, (cell) => {
      seen.push(cell.value as number);
    });
    expect(seen.sort()).toEqual([1, 2, 4]);
    const small: number[] = [];
    forEachCellIn(sheet, { top: 0, left: 0, bottom: 4, right: MAX_COLS - 1 }, (cell) => {
      small.push(cell.value as number);
    });
    expect(small.sort()).toEqual([1, 3]);
  });

  it('lists rows and a row’s cells in order', () => {
    const sheet = sheetWith([
      [9, 4, 1],
      [2, 0, 2],
      [9, 1, 3],
    ]);
    expect(rowsIn(sheet)).toEqual([2, 9]);
    expect(rowCells(sheet, 9).map(([col]) => col)).toEqual([1, 4]);
  });

  it('finds the used range, formatting included', () => {
    expect(usedRange(createSheet(1, 'S'))).toBeUndefined();
    const sheet = sheetWith([
      [2, 3, 1],
      [6, 1, 'x'],
    ]);
    putCell(sheet, 8, 5, { value: null, style: 3 });
    expect(usedRange(sheet)).toEqual({ top: 2, left: 1, bottom: 8, right: 5 });
  });
});

describe('Ctrl+arrow data edges', () => {
  // Column A: 1-3 filled, 4-5 empty, 6 filled.
  const sheet = sheetWith([
    [0, 0, 1],
    [1, 0, 2],
    [2, 0, 3],
    [5, 0, 4],
  ]);

  it('runs to the end of a filled block', () => {
    expect(dataEdge(sheet, 0, 0, 1, 0)).toEqual({ row: 2, col: 0 });
  });

  it('jumps across a gap to the next filled cell', () => {
    expect(dataEdge(sheet, 2, 0, 1, 0)).toEqual({ row: 5, col: 0 });
    expect(dataEdge(sheet, 5, 0, -1, 0)).toEqual({ row: 2, col: 0 });
  });

  it('stops at the sheet edge when nothing is left', () => {
    expect(dataEdge(sheet, 5, 0, 1, 0)).toEqual({ row: MAX_ROWS - 1, col: 0 });
    expect(dataEdge(sheet, 0, 0, 0, 1)).toEqual({ row: 0, col: MAX_COLS - 1 });
    expect(dataEdge(sheet, 0, 3, 0, -1)).toEqual({ row: 0, col: 0 });
    expect(dataEdge(sheet, 0, 0, -1, 0)).toEqual({ row: 0, col: 0 });
  });
});
