import { describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import { applyBorders } from './borders';
import {
  activeStyle,
  growFont,
  indent,
  parseFontSize,
  setFillColor,
  stepDecimals,
  stepFontSize,
  toggleAlign,
  toggleFont,
  toggleUnderline,
} from './cellFormat';
import { formatKeyDown } from './formatKeys';
import { completeFont, formatCategoryLabel, typedFormat } from './formatLists';
import { mergeCells, mergeDiscards, mergeOrAsk, MERGE_WARNING } from './merge';

const range = (top: number, left: number, bottom: number, right: number) => ({
  top,
  left,
  bottom,
  right,
});

function setup() {
  const store = createSheetsStore();
  const sheet = () => activeSheetOf(store.getState());
  const style = (row: number, col: number) =>
    getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), row, col));
  const type = (row: number, col: number, text: string) =>
    store.getState().transact('Typing', (tx) => tx.enter(sheet().id, row, col, text));
  return { store, sheet, style, type };
}

const select = (store: SheetsStore, top: number, left: number, bottom: number, right: number) =>
  store.getState().select(rangeSelection(range(top, left, bottom, right)));

const key = (code: string, shiftKey = false) => ({
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey,
  code,
});

describe('font formatting', () => {
  it('turns bold on for every cell, or off when the active cell has it, in one undo', () => {
    const { store, style } = setup();
    select(store, 0, 0, 1, 1);
    toggleFont(store, 'bold');
    expect(style(1, 1).bold).toBe(true);
    expect(activeStyle(store.getState()).bold).toBe(true);
    expect(store.getState().undoLabel).toBe('Bold');
    toggleFont(store, 'bold');
    expect(style(0, 0).bold).toBe(false);
    store.getState().undo();
    expect(style(1, 0).bold).toBe(true);
  });

  it('switches between single and double underline', () => {
    const { store, style } = setup();
    toggleUnderline(store, 'double');
    expect(style(0, 0).underline).toBe('double');
    toggleUnderline(store, 'single');
    expect(style(0, 0).underline).toBe('single');
    toggleUnderline(store, 'single');
    expect(style(0, 0).underline).toBe('none');
  });

  it("steps each cell's size along Excel's list", () => {
    expect(stepFontSize(11, 1)).toBe(12);
    expect(stepFontSize(13, -1)).toBe(12);
    expect(stepFontSize(72, 1)).toBe(82);
    expect(stepFontSize(8, -1)).toBe(7);
    const { store, style } = setup();
    growFont(store, 1);
    growFont(store, 1);
    expect(style(0, 0).fontSize).toBe(14);
  });

  it('reads sizes Excel accepts, to the half point', () => {
    expect(parseFontSize('10.5')).toBe(10.5);
    expect(parseFontSize('10.3')).toBe(10.5);
    expect(parseFontSize('0')).toBeNull();
    expect(parseFontSize('410')).toBeNull();
    expect(parseFontSize('big')).toBeNull();
  });

  it('fills cells solid, and takes the fill away', () => {
    const { store, style } = setup();
    setFillColor(store, { theme: 4, tint: 0.4 });
    expect(style(0, 0).fill).toEqual({ pattern: 'solid', color: { theme: 4, tint: 0.4 } });
    setFillColor(store, null);
    expect(style(0, 0).fill).toBeNull();
  });

  it('completes font names as they are typed', () => {
    expect(completeFont('cal')).toBe('Calibri');
    expect(completeFont('times')).toBe('Times New Roman');
    expect(completeFont('zz')).toBeUndefined();
  });
});

describe('alignment', () => {
  it('centres, and turns back to General on a second click', () => {
    const { store, style } = setup();
    toggleAlign(store, 'center');
    expect(style(0, 0).hAlign).toBe('center');
    toggleAlign(store, 'center');
    expect(style(0, 0).hAlign).toBe('general');
  });

  it('indents text left, and centring takes the indent away', () => {
    const { store, style } = setup();
    indent(store, 1);
    indent(store, 1);
    expect(style(0, 0)).toMatchObject({ hAlign: 'left', indent: 2 });
    indent(store, -1);
    expect(style(0, 0).indent).toBe(1);
    toggleAlign(store, 'center');
    expect(style(0, 0)).toMatchObject({ hAlign: 'center', indent: 0 });
  });
});

describe('number formats', () => {
  it('adds decimals from the places a General value shows', () => {
    const { store, style, type } = setup();
    type(0, 0, '1.5');
    stepDecimals(store, 1);
    expect(style(0, 0).numFmt).toBe('0.00');
    stepDecimals(store, -1);
    stepDecimals(store, -1);
    expect(style(0, 0).numFmt).toBe('0');
  });

  it('names a code by its category, and reads names and codes typed in the box', () => {
    expect(formatCategoryLabel('General')).toBe('General');
    expect(formatCategoryLabel('0.00%')).toBe('Percentage');
    expect(formatCategoryLabel('m/d/yyyy')).toBe('Date');
    expect(typedFormat('percentage')).toBe('0.00%');
    expect(typedFormat('0.000')).toBe('0.000');
    expect(typedFormat('  ')).toBeNull();
  });
});

describe('borders', () => {
  it('draws outside borders on the edges of the selection only', () => {
    const { store, style } = setup();
    select(store, 1, 1, 3, 3);
    applyBorders(store, 'outside');
    expect(style(1, 2).borderTop?.style).toBe('thin');
    expect(style(1, 2).borderBottom).toBeNull();
    expect(style(3, 1)).toMatchObject({
      borderLeft: { style: 'thin' },
      borderBottom: { style: 'thin' },
    });
    expect(style(2, 2)).toMatchObject({ borderTop: null, borderLeft: null });
    expect(store.getState().undoLabel).toBe('Outside Borders');
  });

  it('draws every edge with All Borders, and No Border takes them all off', () => {
    const { store, style } = setup();
    select(store, 0, 0, 1, 1);
    applyBorders(store, 'all');
    expect(style(1, 1).borderTop?.style).toBe('thin');
    applyBorders(store, 'none');
    expect(style(1, 1).borderTop).toBeNull();
  });

  it('puts a double line under a top border', () => {
    const { store, style } = setup();
    select(store, 0, 0, 2, 0);
    applyBorders(store, 'topDoubleBottom');
    expect(style(0, 0).borderTop?.style).toBe('thin');
    expect(style(2, 0).borderBottom?.style).toBe('double');
    expect(style(1, 0).borderBottom).toBeNull();
  });
});

describe('merging', () => {
  it('merges and centres, keeping the top-left value, and unmerges on a second click', () => {
    const { store, sheet, style, type } = setup();
    type(0, 0, 'Title');
    type(0, 2, 'lost');
    select(store, 0, 0, 0, 3);
    expect(mergeDiscards(sheet(), store.getState().selection.ranges, 'center')).toBe(true);
    mergeCells(store, 'center');
    expect(sheet().merges).toEqual([range(0, 0, 0, 3)]);
    expect(getValue(sheet(), 0, 0)).toBe('Title');
    expect(getValue(sheet(), 0, 2)).toBeNull();
    expect(style(0, 0).hAlign).toBe('center');
    mergeCells(store, 'center');
    expect(sheet().merges).toEqual([]);
    store.getState().undo();
    store.getState().undo();
    expect(getValue(sheet(), 0, 2)).toBe('lost');
  });

  it('merges each row with Merge Across', () => {
    const { store, sheet } = setup();
    select(store, 0, 0, 1, 2);
    mergeCells(store, 'across');
    expect(sheet().merges).toEqual([range(0, 0, 0, 2), range(1, 0, 1, 2)]);
    mergeCells(store, 'unmerge');
    expect(sheet().merges).toEqual([]);
  });

  it('asks before throwing values away', () => {
    const { store, sheet, type } = setup();
    type(1, 1, 'x');
    select(store, 0, 0, 1, 1);
    mergeOrAsk(store, 'cells');
    expect(store.getState()).toMatchObject({ dialog: MERGE_WARNING, dialogTarget: 'cells' });
    expect(sheet().merges).toEqual([]);
    store.getState().set({ dialog: null });
    store.getState().select(cellSelection(5, 5));
    mergeOrAsk(store, 'cells');
    expect(store.getState().dialog).toBeNull();
  });
});

describe('formatting keys', () => {
  it('toggles bold with Ctrl+B and Ctrl+2, and formats currency with Ctrl+Shift+$', () => {
    const { store, style } = setup();
    expect(formatKeyDown(store, key('KeyB'))).toBe(true);
    expect(style(0, 0).bold).toBe(true);
    formatKeyDown(store, key('Digit2'));
    expect(style(0, 0).bold).toBe(false);
    formatKeyDown(store, key('Digit4', true));
    expect(style(0, 0).numFmt).toBe('$#,##0.00_);($#,##0.00)');
    formatKeyDown(store, key('Digit7', true));
    expect(style(0, 0).borderRight?.style).toBe('thin');
  });

  it('leaves keys alone while a cell is being typed in', () => {
    const { store } = setup();
    store.getState().set({
      edit: {
        mode: 'enter',
        sheetId: store.getState().activeSheet,
        row: 0,
        col: 0,
        text: '',
        selStart: 0,
        selEnd: 0,
        where: 'cell',
        pointing: null,
      },
    });
    expect(formatKeyDown(store, key('KeyB'))).toBe(false);
    expect(formatKeyDown(store, key('KeyQ'))).toBe(false);
  });
});
