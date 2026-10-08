import { describe, expect, it } from 'vitest';

import { styleIdAt } from '../../../shared/model/styleAt';
import { getStyle, type BorderEdge } from '../../../shared/model/styles';
import { rangeSelection } from '../../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../../shared/store/store';

import { edgeAt } from './borderPreview';
import { gradientFor, shadingOf } from './gradients';
import { applyFormatCells, readSelection, withBorders } from './formatCells';
import { dialAngle } from './orientation';

function setup() {
  const store = createSheetsStore();
  const sheet = () => activeSheetOf(store.getState());
  const style = (row: number, col: number) =>
    getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), row, col));
  const select = (top: number, left: number, bottom: number, right: number) =>
    store.getState().select(rangeSelection({ top, left, bottom, right }));
  return { store, sheet, style, select };
}

const THIN: BorderEdge = { style: 'thin', color: '#000000' };
const THICK: BorderEdge = { style: 'thick', color: '#FF0000' };

describe('Format Cells', () => {
  it('opens on the active cell, marking what the selection disagrees on', () => {
    const { store, select } = setup();
    select(0, 0, 0, 0);
    applyFormatCells(store, { style: { bold: true, fontSize: 14 }, borders: {} });
    select(0, 0, 1, 0);
    const look = readSelection(store.getState());
    expect(look.style.bold).toBe(true);
    expect(look.mixed.has('bold')).toBe(true);
    expect(look.mixed.has('italic')).toBe(false);
    expect(look.rows).toBe(true);
    expect(look.cols).toBe(false);
  });

  it('changes only what was touched, as one undo step', () => {
    const { store, style, select } = setup();
    select(0, 0, 0, 0);
    applyFormatCells(store, { style: { italic: true }, borders: {} });
    select(0, 0, 1, 1);
    applyFormatCells(store, { style: { numFmt: '0.00%' }, borders: {} });
    expect(style(0, 0)).toMatchObject({ italic: true, numFmt: '0.00%' });
    expect(style(1, 1)).toMatchObject({ italic: false, numFmt: '0.00%' });
    store.getState().undo();
    expect(style(1, 1).numFmt).toBe('General');
    expect(style(0, 0).italic).toBe(true);
  });

  it('puts outline, inside and diagonal edges where Excel does', () => {
    const { store, style, select } = setup();
    select(1, 1, 2, 2);
    applyFormatCells(store, {
      style: {},
      borders: { top: THICK, left: THICK, insideH: THIN, insideV: THIN, diagonalDown: THIN },
    });
    expect(style(1, 1)).toMatchObject({ borderTop: THICK, borderLeft: THICK, borderBottom: THIN });
    expect(style(1, 1).borderRight).toEqual(THIN);
    expect(style(2, 2)).toMatchObject({ borderTop: THIN, borderLeft: THIN, borderBottom: null });
    expect(style(2, 2).borderDiagonalDown).toEqual(THIN);
    const look = readSelection(store.getState());
    expect(look.borders.top).toEqual(THICK);
    expect(look.borders.insideH).toEqual(THIN);
    expect(look.borders.bottom).toBeNull();
  });

  it('shows an edge the cells along it disagree on as mixed', () => {
    const { store, select } = setup();
    select(0, 0, 0, 0);
    applyFormatCells(store, { style: {}, borders: { top: THIN } });
    select(0, 0, 0, 1);
    expect(readSelection(store.getState()).borders.top).toBe('mixed');
  });

  it('merges and unmerges from the Merge cells box', () => {
    const { store, sheet, select } = setup();
    select(0, 0, 1, 1);
    applyFormatCells(store, { style: {}, borders: {}, merge: true });
    expect(sheet().merges).toHaveLength(1);
    expect(readSelection(store.getState()).merged).toBe(true);
    applyFormatCells(store, { style: {}, borders: {}, merge: false });
    expect(sheet().merges).toHaveLength(0);
  });

  it('puts cells showing a deleted custom format back to General', () => {
    const { store, style, select } = setup();
    select(3, 3, 3, 3);
    applyFormatCells(store, { style: { numFmt: '0.000" kg"' }, borders: {} });
    select(0, 0, 0, 0);
    applyFormatCells(store, { style: {}, borders: {}, deletedFormats: ['0.000" kg"'] });
    expect(style(3, 3).numFmt).toBe('General');
  });

  it('keeps the Border tab edges on a style for the Style dialog', () => {
    const { style } = setup();
    const next = withBorders(style(0, 0), { top: THIN, insideH: THICK });
    expect(next.borderTop).toEqual(THIN);
    expect(next.borderBottom).toBeNull();
  });
});

describe('Format Cells controls', () => {
  it('turns a point on the dial into its angle', () => {
    expect(dialAngle(76, 66)).toBe(0);
    expect(dialAngle(18, 8)).toBe(90);
    expect(dialAngle(18, 130)).toBe(-90);
    expect(dialAngle(59, 25)).toBe(45);
  });

  it('finds the edge a click on the border preview means', () => {
    expect(edgeAt(100, 14, true, true)).toBe('top');
    expect(edgeAt(100, 65, true, true)).toBe('insideH');
    expect(edgeAt(100, 65, false, false)).not.toBe('insideH');
    expect(edgeAt(14, 60, true, true)).toBe('left');
    expect(edgeAt(30, 30, true, true)).toBe('diagonalDown');
    expect(edgeAt(80, 30, true, true)).toBe('diagonalUp');
  });

  it('makes Fill Effects gradients and reads them back', () => {
    const horizontal = gradientFor('#FFFFFF', '#000000', 'horizontal', 0);
    expect(horizontal).toMatchObject({ type: 'linear', degree: 90 });
    expect(shadingOf(horizontal)).toEqual(['horizontal', 0]);
    const out = gradientFor('#FFFFFF', '#000000', 'vertical', 2);
    expect(out.stops.map((stop) => stop.color)).toEqual(['#FFFFFF', '#000000', '#FFFFFF']);
    expect(shadingOf(out)).toEqual(['vertical', 2]);
    expect(shadingOf(gradientFor('#FFFFFF', '#000000', 'diagonalDown', 1))).toEqual([
      'diagonalDown',
      1,
    ]);
    const corner = gradientFor('#FFFFFF', '#000000', 'fromCorner', 3);
    expect(corner).toMatchObject({ type: 'path', left: 1, top: 1, right: 1, bottom: 1 });
    expect(shadingOf(corner)).toEqual(['fromCorner', 3]);
    expect(gradientFor('#FFFFFF', '#000000', 'fromCenter', 0)).toMatchObject({ left: 0.5 });
  });
});
