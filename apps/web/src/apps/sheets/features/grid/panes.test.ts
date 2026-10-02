import { describe, expect, it } from 'vitest';

import { sheetAxes } from '../../shared/layout/axes';
import { createSheet } from '../../shared/model/sheet';

import { cellAtPoint, chunked, paneGeometry, panesOf } from './panes';

describe('panes', () => {
  it('has one pane scrolled as the store says without frozen panes', () => {
    const sheet = createSheet(1, 'Sheet1');
    const axes = sheetAxes(sheet, 0);
    const [main, ...rest] = panesOf(sheet, axes, { x: 64, y: 40 }, 640, 400);
    expect(rest).toEqual([]);
    expect(main).toMatchObject({ key: 'main', originX: 64, originY: 40, left: 0, top: 0 });
    const geometry = paneGeometry(main!, sheet, axes, 1);
    expect(geometry.rows).toEqual({ first: 2, last: 21 });
    expect(geometry.cols).toEqual({ first: 1, last: 10 });
    expect(geometry.rect({ top: 2, left: 1, bottom: 3, right: 2 })).toEqual({
      left: 0,
      top: 0,
      width: 128,
      height: 40,
    });
  });

  it('splits into four with rows and columns frozen, only the main one scrolling both ways', () => {
    const sheet = createSheet(1, 'Sheet1');
    sheet.freeze = { rows: 2, cols: 1 };
    const axes = sheetAxes(sheet, 0);
    const panes = panesOf(sheet, axes, { x: 640, y: 200 }, 640, 400);
    expect(
      panes.map((pane) => [pane.key, pane.left, pane.top, pane.originX, pane.originY]),
    ).toEqual([
      ['corner', 0, 0, 0, 0],
      ['top', 64, 0, 704, 0],
      ['left', 0, 40, 0, 240],
      ['main', 64, 40, 704, 240],
    ]);
    expect(cellAtPoint(panes, axes, 10, 10)).toMatchObject({ row: 0, col: 0 });
    expect(cellAtPoint(panes, axes, 70, 45)).toMatchObject({ row: 12, col: 11 });
  });

  it('draws whole chunks round what shows', () => {
    expect(chunked({ first: 5, last: 40 }, 32, 0, 100)).toEqual({ from: 0, to: 63 });
    expect(chunked({ first: 1048570, last: 1048575 }, 32, 0, 1048575)).toEqual({
      from: 1048544,
      to: 1048575,
    });
  });
});
