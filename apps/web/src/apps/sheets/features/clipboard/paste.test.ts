import { describe, expect, it } from 'vitest';

import { MAX_ROWS, type RangeRef } from '../../shared/model/address';
import { getCell, getValue } from '../../shared/model/cells';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  applyPaste,
  MERGED_CELL,
  NOT_SAME_SHAPE,
  NOT_SAME_SHAPE_CUT,
  pasteArea,
  splitsMerge,
  type ClipboardExtension,
  type PasteOptions,
} from './paste';
import {
  copyRange,
  copyRanges,
  MULTIPLE_SELECTIONS,
  transposeSnapshot,
  type Snapshot,
} from './snapshot';

const range = (top: number, left: number, bottom = top, right = left): RangeRef => ({
  top,
  left,
  bottom,
  right,
});

function setup() {
  const store = createSheetsStore();
  const sheet = () => activeSheetOf(store.getState());
  const type = (row: number, col: number, text: string) =>
    store.getState().transact('Typing', (tx) => tx.enter(sheet().id, row, col, text));
  const value = (row: number, col: number) => getValue(sheet(), row, col);
  const formula = (row: number, col: number) => getCell(sheet(), row, col)?.formula;
  const style = (row: number, col: number) =>
    getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), row, col));
  const copy = (r: RangeRef) => copyRange(store.getState().engine.workbook, sheet(), r);
  const paste = (
    snapshot: Snapshot,
    dest: RangeRef,
    options: PasteOptions = {},
    extensions: ClipboardExtension[] = [],
  ) => {
    const source = options.transpose ? transposeSnapshot(snapshot) : snapshot;
    const area = pasteArea(source, dest);
    if (typeof area === 'string') throw new Error(area);
    store
      .getState()
      .transact('Paste', (tx) => applyPaste(tx, sheet().id, source, area, options, extensions));
    return area.range;
  };
  return { store, sheet, type, value, formula, style, copy, paste };
}

describe('pasteArea', () => {
  const snap = (rows: number, cols: number, whole: Partial<Snapshot> = {}) =>
    ({ rows, cols, wholeCols: false, wholeRows: false, ...whole }) as Snapshot;

  it('takes the copied size from one cell', () => {
    expect(pasteArea(snap(2, 3), range(5, 5))).toEqual({
      range: range(5, 5, 6, 7),
      down: 1,
      across: 1,
    });
  });

  it('repeats to fill a multiple of the copied size, else pastes it once', () => {
    expect(pasteArea(snap(2, 1), range(0, 0, 5, 2))).toEqual({
      range: range(0, 0, 5, 2),
      down: 3,
      across: 3,
    });
    expect(pasteArea(snap(2, 2), range(0, 0, 4, 3))).toEqual({
      range: range(0, 0, 1, 3),
      down: 1,
      across: 2,
    });
  });

  it('refuses whole columns away from row 1, cuts of another size, and the sheet edge', () => {
    expect(pasteArea(snap(MAX_ROWS, 1, { wholeCols: true }), range(3, 0))).toBe(NOT_SAME_SHAPE);
    expect(pasteArea(snap(MAX_ROWS, 1, { wholeCols: true }), range(0, 4))).toMatchObject({
      range: range(0, 4, MAX_ROWS - 1, 4),
    });
    expect(pasteArea(snap(2, 2), range(0, 0, 3, 3), { cut: true })).toBe(NOT_SAME_SHAPE_CUT);
    expect(pasteArea(snap(3, 1), range(MAX_ROWS - 2, 0))).toBe(NOT_SAME_SHAPE);
  });
});

describe('copy and paste', () => {
  it('pastes values and shifts relative references', () => {
    const { type, copy, paste, value, formula } = setup();
    type(0, 0, '1');
    type(1, 0, '2');
    type(0, 1, '=A1*10');
    type(1, 1, '=$A$1+A2');
    paste(copy(range(0, 0, 1, 1)), range(4, 2));
    expect(value(4, 2)).toBe(1);
    expect(formula(4, 3)).toBe('C5*10');
    expect(formula(5, 3)).toBe('$A$1+C6');
    expect(value(5, 3)).toBe(1 + 2);
  });

  it('repeats one cell over a selection', () => {
    const { type, copy, paste, formula } = setup();
    type(0, 0, '=B1');
    paste(copy(range(0, 0)), range(2, 0, 4, 1));
    expect(formula(4, 1)).toBe('C5');
  });

  it('pastes formatting and merges, replacing those inside the area', () => {
    const { store, sheet, type, copy, paste, style } = setup();
    type(0, 0, 'Title');
    store.getState().transact('Format', (tx) => {
      tx.patchStyle(sheet().id, [range(0, 0)], { bold: true, numFmt: '0.00' });
      tx.setMerges(sheet().id, [range(0, 0, 0, 1)]);
    });
    paste(copy(range(0, 0, 0, 1)), range(3, 3));
    expect(style(3, 3).bold).toBe(true);
    expect(sheet().merges).toContainEqual(range(3, 3, 3, 4));
    expect(splitsMerge(sheet(), range(3, 4, 3, 5))).toBe(true);
    expect(MERGED_CELL).toMatch(/merged cell/);
  });

  it('pastes values, formats or number formats alone', () => {
    const { store, sheet, type, copy, paste, value, formula, style } = setup();
    type(0, 0, '4');
    type(0, 1, '=A1*2');
    store
      .getState()
      .transact('Format', (tx) =>
        tx.patchStyle(sheet().id, [range(0, 0, 0, 1)], { italic: true, numFmt: '0.0' }),
      );
    const snapshot = copy(range(0, 0, 0, 1));
    paste(snapshot, range(2, 0), { what: 'values' });
    expect(formula(2, 1)).toBeUndefined();
    expect(value(2, 1)).toBe(8);
    expect(style(2, 1).italic).toBe(false);
    paste(snapshot, range(3, 0), { what: 'formats' });
    expect(value(3, 0)).toBeNull();
    expect(style(3, 0).italic).toBe(true);
    paste(snapshot, range(4, 0), { what: 'valuesAndNumberFormats' });
    expect(style(4, 0)).toMatchObject({ italic: false, numFmt: '0.0' });
  });

  it('keeps borders with All except borders', () => {
    const { store, sheet, type, copy, paste, style } = setup();
    type(0, 0, 'x');
    const edge = { style: 'thin' as const, color: '#000000' };
    store.getState().transact('Format', (tx) => {
      tx.patchStyle(sheet().id, [range(0, 0)], { bold: true });
      tx.patchStyle(sheet().id, [range(5, 0)], { borderTop: edge });
    });
    paste(copy(range(0, 0)), range(5, 0), { what: 'allExceptBorders' });
    expect(style(5, 0)).toMatchObject({ bold: true, borderTop: edge });
  });

  it('combines numbers and formulas by an operation', () => {
    const { type, copy, paste, value, formula } = setup();
    type(0, 0, '2');
    type(0, 1, 'text');
    type(0, 2, '=A1');
    type(2, 0, '10');
    type(2, 1, '10');
    type(2, 2, '10');
    type(2, 3, '=5');
    paste(copy(range(0, 0, 0, 2)), range(2, 0), { operation: 'multiply' });
    expect(value(2, 0)).toBe(20);
    expect(value(2, 1)).toBe('text');
    expect(formula(2, 2)).toBe('10*(A3)');
    paste(copy(range(0, 0)), range(2, 3), { operation: 'subtract' });
    expect(formula(2, 3)).toBe('(5)-2');
    type(4, 0, '0');
    paste(copy(range(4, 0)), range(2, 0), { operation: 'divide' });
    expect(value(2, 0)).toEqual({ error: '#DIV/0!' });
  });

  it('skips blanks, transposes and links', () => {
    const { type, copy, paste, value, formula } = setup();
    type(0, 0, '1');
    type(0, 2, '3');
    type(3, 1, 'keep');
    paste(copy(range(0, 0, 0, 2)), range(3, 0), { skipBlanks: true });
    expect(value(3, 1)).toBe('keep');
    expect(paste(copy(range(0, 0, 0, 2)), range(5, 0), { transpose: true })).toEqual(
      range(5, 0, 7, 0),
    );
    expect(value(7, 0)).toBe(3);
    paste(copy(range(0, 0)), range(10, 0), { link: true });
    expect(formula(10, 0)).toBe('$A$1');
    paste(copy(range(0, 0, 0, 1)), range(11, 0), { link: true });
    expect(formula(11, 1)).toBe('B1');
  });

  it('brings whole columns with their width and style', () => {
    const { store, sheet, type, copy, paste, value, style } = setup();
    type(2, 0, 'a');
    store.getState().transact('Size', (tx) => {
      tx.setColWidth(sheet().id, 0, 120);
      tx.patchStyle(sheet().id, [range(0, 0, MAX_ROWS - 1, 0)], { bold: true });
    });
    type(0, 3, 'gone');
    paste(copy(range(0, 0, MAX_ROWS - 1, 0)), range(0, 3, MAX_ROWS - 1, 3));
    expect(sheet().colWidths.get(3)).toBe(120);
    expect(value(2, 3)).toBe('a');
    expect(value(0, 3)).toBeNull();
    expect(style(500, 3).bold).toBe(true);
  });

  it('copies ranges sharing rows side by side, and refuses others', () => {
    const { store, sheet, type } = setup();
    type(0, 0, 'a');
    type(0, 3, 'd');
    const book = store.getState().engine.workbook;
    const joined = copyRanges(book, sheet(), [range(0, 3), range(0, 0)]);
    expect(joined).toMatchObject({ rows: 1, cols: 2 });
    expect(copyRanges(book, sheet(), [range(0, 0), range(1, 1)])).toBe(MULTIPLE_SELECTIONS);
  });

  it('hands extensions what they copied', () => {
    const { copy, paste } = setup();
    const pasted: unknown[] = [];
    const extension: ClipboardExtension = {
      id: 'notes',
      kind: 'comments',
      copy: () => 'note',
      paste: (_tx, data, target) => pasted.push(data, target.range),
    };
    const snapshot = copy(range(0, 0));
    snapshot.extras.notes = 'note';
    paste(snapshot, range(1, 1), { what: 'values' }, [extension]);
    expect(pasted).toEqual([]);
    paste(snapshot, range(1, 1), { what: 'comments' }, [extension]);
    expect(pasted).toEqual(['note', range(1, 1)]);
  });
});
