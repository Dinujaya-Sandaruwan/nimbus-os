import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS } from '../model/address';
import { getCell } from '../model/cells';
import { styleIdAt } from '../model/styleAt';
import { getStyle } from '../model/styles';
import { createWorkbook } from '../model/workbook';

import { cellSelection } from './selection';
import { activeSheetOf, createSheetsStore, isDirty } from './store';

function setup() {
  const store = createSheetsStore(createWorkbook());
  const sheetId = store.getState().activeSheet;
  return { store, sheetId, sheet: () => activeSheetOf(store.getState()) };
}

describe('Sheets store', () => {
  it('types into cells, recalculating once a transaction ends', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, '2');
      tx.enter(sheetId, 1, 0, '=A1*3');
    });
    const { engine } = store.getState();
    expect(engine.getValue(sheetId, 1, 0)).toBe(6);
    expect(engine.getFormula(sheetId, 1, 0)).toBe('=A1*3');
  });

  it('gives a cell the format typed with its value', () => {
    const { store, sheetId, sheet } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '12%'));
    expect(store.getState().engine.getValue(sheetId, 0, 0)).toBe(0.12);
    const style = getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), 0, 0));
    expect(style.numFmt).toBe('0%');
  });

  it('marks the rows that changed and the workbook edited', () => {
    const { store, sheetId } = setup();
    const { revisions } = store.getState();
    const before = revisions.row(sheetId, 4);
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 4, 1, 'x'));
    expect(revisions.row(sheetId, 4)).toBeGreaterThan(before);
    expect(revisions.row(sheetId, 5)).toBe(0);
    expect(store.getState().revision).toBe(1);
    expect(isDirty(store.getState())).toBe(true);
    store.getState().markSaved('/home/Book1.xlsx', 'Book1.xlsx');
    expect(isDirty(store.getState())).toBe(false);
  });

  it('formats whole columns so cells typed later take it', () => {
    const { store, sheetId, sheet } = setup();
    store.getState().transact('Bold', (tx) => {
      tx.enter(sheetId, 3, 2, 'kept');
      tx.patchStyle(sheetId, [{ top: 0, bottom: MAX_ROWS - 1, left: 2, right: 2 }], {
        bold: true,
      });
    });
    const { styles } = store.getState().engine.workbook;
    expect(getStyle(styles, styleIdAt(sheet(), 3, 2)).bold).toBe(true);
    expect(getStyle(styles, styleIdAt(sheet(), 900, 2)).bold).toBe(true);
    expect(getCell(sheet(), 900, 2)).toBeUndefined();
  });

  it('formats the whole sheet by its columns, not a style for every row', () => {
    const { store, sheetId, sheet } = setup();
    const start = performance.now();
    store.getState().transact('Bold', (tx) => {
      tx.enter(sheetId, 2, 2, 'kept');
      tx.patchStyle(sheetId, [{ top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 }], {
        bold: true,
      });
    });
    expect(performance.now() - start).toBeLessThan(2000);
    const { styles } = store.getState().engine.workbook;
    expect(sheet().rowStyles.size).toBe(0);
    expect(getStyle(styles, styleIdAt(sheet(), 2, 2)).bold).toBe(true);
    expect(getStyle(styles, styleIdAt(sheet(), 500_000, 9000)).bold).toBe(true);
  });

  it('toggles from each cell’s own style', () => {
    const { store, sheetId, sheet } = setup();
    const range = { top: 0, bottom: 1, left: 0, right: 0 };
    store.getState().transact('Italic', (tx) => {
      tx.patchStyle(sheetId, [{ top: 0, bottom: 0, left: 0, right: 0 }], { italic: true });
      tx.patchStyle(sheetId, [range], (style) => ({ italic: !style.italic }));
    });
    const { styles } = store.getState().engine.workbook;
    expect(getStyle(styles, styleIdAt(sheet(), 0, 0)).italic).toBe(false);
    expect(getStyle(styles, styleIdAt(sheet(), 1, 0)).italic).toBe(true);
    // A cell back to Normal with nothing in it isn't kept.
    expect(getCell(sheet(), 0, 0)).toBeUndefined();
  });

  it('keeps each sheet’s selection and scroll while another shows', () => {
    const { store, sheetId } = setup();
    const added = store
      .getState()
      .transact('Insert Sheet', (tx) => tx.structure((engine) => engine.addSheet()))!.sheetId;
    store.getState().select(cellSelection(5, 5), { reveal: false });
    store.getState().scrollTo(100, 40);
    store.getState().setActiveSheet(added);
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
    expect(store.getState().scroll).toEqual({ x: 0, y: 0 });
    store.getState().setActiveSheet(sheetId);
    expect(store.getState().selection.active).toEqual({ row: 5, col: 5 });
    expect(store.getState().scroll).toEqual({ x: 100, y: 40 });
  });

  it('scrolls the least needed to show a cell', () => {
    const { store } = setup();
    store.getState().set({ viewport: { width: 640, height: 200 } });
    store.getState().reveal(20, 0);
    // Row 21 ends at 420px: scrolled so it ends at the bottom.
    expect(store.getState().scroll).toEqual({ x: 0, y: 220 });
    store.getState().reveal(15, 0);
    expect(store.getState().scroll.y).toBe(220);
    store.getState().reveal(2, 12);
    expect(store.getState().scroll).toEqual({ x: 832 - 640, y: 40 });
  });

  it('zooms the sheet showing, keeping the scroll in proportion', () => {
    const { store, sheet } = setup();
    store.getState().scrollTo(0, 200);
    store.getState().setZoom(200);
    expect(sheet().zoom).toBe(200);
    expect(store.getState().scroll.y).toBe(400);
    store.getState().setZoom(1000);
    expect(sheet().zoom).toBe(400);
  });

  it('opens a dialog afresh each time and toggles panes', () => {
    const { store } = setup();
    store.getState().openDialog('format-cells');
    store.getState().openDialog('format-cells');
    expect(store.getState().dialogShown).toBe(2);
    store.getState().togglePane('functions');
    expect(store.getState().pane).toBe('functions');
    store.getState().togglePane('functions');
    expect(store.getState().pane).toBeNull();
  });

  it('loads another workbook in place of the one showing', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'old'));
    const next = createWorkbook();
    store.getState().load(next, '/home/New.xlsx', 'New.xlsx');
    const state = store.getState();
    expect(state.engine.workbook).toBe(next);
    expect(state.name).toBe('New.xlsx');
    expect(isDirty(state)).toBe(false);
  });
});
