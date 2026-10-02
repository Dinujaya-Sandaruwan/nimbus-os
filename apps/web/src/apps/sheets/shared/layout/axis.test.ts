import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from '../model/address';
import { createSheet } from '../model/sheet';

import { Axis, colAxis, rowAxis } from './axis';

describe('Axis', () => {
  it('places rows of the default size', () => {
    const axis = new Axis(100, 20, new Map());
    expect(axis.offset(0)).toBe(0);
    expect(axis.offset(5)).toBe(100);
    expect(axis.size(7)).toBe(20);
    expect(axis.total).toBe(2000);
    expect(axis.indexAt(0)).toBe(0);
    expect(axis.indexAt(19.5)).toBe(0);
    expect(axis.indexAt(20)).toBe(1);
    expect(axis.indexAt(99999)).toBe(99);
  });

  it('accounts for sizes that differ and hidden rows', () => {
    const axis = new Axis(
      100,
      20,
      new Map([
        [2, 50],
        [4, 0],
      ]),
    );
    expect(axis.offset(3)).toBe(90);
    expect(axis.size(4)).toBe(0);
    expect(axis.offset(5)).toBe(110);
    expect(axis.indexAt(60)).toBe(2);
    // A hidden row is never found: its boundary belongs to the row after.
    expect(axis.indexAt(109)).toBe(3);
    expect(axis.indexAt(110)).toBe(5);
  });

  it('scales by the zoom', () => {
    const axis = new Axis(10, 20, new Map([[1, 40]]), 0.5);
    expect(axis.base).toBe(10);
    expect(axis.offset(2)).toBe(30);
  });

  it('finds rows near the end of a full sheet quickly', () => {
    const sheet = createSheet(1, 'Sheet1');
    for (let row = 0; row < 1000; row++) sheet.rowHeights.set(row * 1000, 30);
    const axis = rowAxis(sheet);
    const last = MAX_ROWS - 1;
    expect(axis.indexAt(axis.offset(last) + 1)).toBe(last);
    expect(colAxis(sheet).offset(1)).toBe(64);
  });

  it('skips hidden rows when looking for the next shown', () => {
    const axis = new Axis(
      10,
      20,
      new Map([
        [0, 0],
        [1, 0],
        [9, 0],
      ]),
    );
    expect(axis.nextShown(0)).toBe(2);
    expect(axis.prevShown(1)).toBe(2);
    expect(axis.nextShown(9)).toBe(8);
  });
});
