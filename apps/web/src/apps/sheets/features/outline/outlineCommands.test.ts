import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import { getCell, getValue } from '../../shared/model/cells';
import { getStyle } from '../../shared/model/styles';
import { ALERT } from '../../shared/store/alert';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import { axisOf, outlineGroups } from './logic/group';
import {
  NO_LIST,
  OUTLINE_GROUP,
  SUBTOTAL_DIALOG,
  applySubtotals,
  autoOutlineSelection,
  clearSheetOutline,
  groupSelection,
  openSubtotal,
  outlineKeyDown,
  removeAllSubtotals,
  setDetail,
  showOutlineLevel,
  subtotalList,
  toggleOutlineGroup,
} from './outlineCommands';

const rows = (top: number, bottom: number) =>
  rangeSelection({ top, bottom, left: 0, right: MAX_COLS - 1 });
const cols = (left: number, right: number) =>
  rangeSelection({ top: 0, bottom: MAX_ROWS - 1, left, right });

const sheet = (store: SheetsStore) => activeSheetOf(store.getState());
const levels = (store: SheetsStore) => [...(sheet(store).outline?.rows ?? [])];

/** Region and amount, by region: East, East, West, then a header. */
function list(): SheetsStore {
  const store = createSheetsStore();
  const state = store.getState();
  const id = state.activeSheet;
  state.transact('x', (tx) => {
    tx.setCell(id, 0, 0, 'Region');
    tx.setCell(id, 0, 1, 'Sales');
    const data: [string, number][] = [
      ['East', 1],
      ['East', 2],
      ['West', 4],
    ];
    data.forEach(([region, sales], index) => {
      tx.setCell(id, index + 1, 0, region);
      tx.setCell(id, index + 1, 1, sales);
    });
  });
  return store;
}

describe('Group and Ungroup', () => {
  it('groups whole rows a level deeper and ungroups them, undoably', () => {
    const store = list();
    store.getState().select(rows(1, 2));
    groupSelection(store);
    expect(levels(store)).toEqual([
      [1, 1],
      [2, 1],
    ]);
    groupSelection(store);
    expect(sheet(store).outline?.rows.get(1)).toBe(2);
    groupSelection(store, true);
    expect(sheet(store).outline?.rows.get(1)).toBe(1);
    store.getState().undo();
    expect(sheet(store).outline?.rows.get(1)).toBe(2);
    groupSelection(store, true);
    groupSelection(store, true);
    expect(sheet(store).outline).toBeUndefined();
  });

  it('groups whole columns, and asks which for a range of cells', () => {
    const store = list();
    store.getState().select(cols(0, 1));
    groupSelection(store);
    expect([...(sheet(store).outline?.cols ?? [])]).toEqual([
      [0, 1],
      [1, 1],
    ]);
    store.getState().select(cellSelection(1, 1));
    groupSelection(store, true);
    expect(store.getState().dialog).toBe(OUTLINE_GROUP);
    expect(store.getState().dialogTarget).toBe('ungroup');
  });

  it('hides and shows a group’s detail from its summary row', () => {
    const store = list();
    store.getState().select(rows(1, 2));
    groupSelection(store);
    store.getState().select(cellSelection(3, 0));
    setDetail(store, false);
    expect([...sheet(store).hiddenRows].sort()).toEqual([1, 2]);
    expect([...(sheet(store).outline?.collapsedRows ?? [])]).toEqual([3]);
    setDetail(store, true);
    expect(sheet(store).hiddenRows.size).toBe(0);
    store.getState().undo();
    expect(sheet(store).hiddenRows.size).toBe(2);
  });

  it('works the outline bar’s level and + / − buttons, undoably', () => {
    const store = list();
    store.getState().select(rows(1, 2));
    groupSelection(store);
    showOutlineLevel(store, 'rows', 1);
    expect([...sheet(store).hiddenRows].sort()).toEqual([1, 2]);
    const [only] = outlineGroups(axisOf(sheet(store), 'rows'));
    expect(only?.collapsed).toBe(true);
    if (only) toggleOutlineGroup(store, 'rows', only);
    expect(sheet(store).hiddenRows.size).toBe(0);
    store.getState().undo();
    expect(sheet(store).hiddenRows.size).toBe(2);
    showOutlineLevel(store, 'rows', 2);
    expect(sheet(store).hiddenRows.size).toBe(0);
  });

  it('clears the outline, leaving hidden rows hidden', () => {
    const store = list();
    store.getState().select(rows(1, 2));
    groupSelection(store);
    store.getState().select(cellSelection(3, 0));
    setDetail(store, false);
    clearSheetOutline(store);
    expect(sheet(store).outline).toBeUndefined();
    expect(sheet(store).hiddenRows.size).toBe(2);
  });

  it('takes Shift+Alt+Right and Shift+Alt+Left', () => {
    const store = list();
    store.getState().select(rows(1, 2));
    const key = (code: string) =>
      outlineKeyDown(store, { ctrlKey: false, metaKey: false, altKey: true, shiftKey: true, code });
    expect(key('ArrowRight')).toBe(true);
    expect(levels(store)).toHaveLength(2);
    expect(key('ArrowLeft')).toBe(true);
    expect(sheet(store).outline).toBeUndefined();
    expect(key('ArrowUp')).toBe(false);
  });
});

describe('Auto Outline', () => {
  it('groups the rows a total adds up, or says it cannot', () => {
    const store = list();
    const id = store.getState().activeSheet;
    store.getState().select(cellSelection(1, 1));
    autoOutlineSelection(store);
    expect(store.getState().dialog).toBe(ALERT);
    store.getState().set({ dialog: null, dialogTarget: null });
    store.getState().transact('x', (tx) => tx.setCell(id, 4, 1, { formula: 'SUM(B2:B4)' }));
    autoOutlineSelection(store);
    expect(levels(store)).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
  });
});

describe('Subtotal', () => {
  it('finds the list around the selection, or says there is none', () => {
    const store = list();
    store.getState().select(cellSelection(2, 1));
    expect(subtotalList(store)).toEqual({ top: 0, left: 0, bottom: 3, right: 1 });
    openSubtotal(store);
    expect(store.getState().dialog).toBe(SUBTOTAL_DIALOG);
    store.getState().select(cellSelection(20, 20));
    openSubtotal(store);
    expect(store.getState().dialog).toBe(ALERT);
    expect(store.getState().dialogTarget).toBe(NO_LIST);
  });

  it('adds total rows and an outline, then takes them out again, each undoably', () => {
    const store = list();
    const listRange = { top: 0, left: 0, bottom: 3, right: 1 };
    const choice = {
      groupBy: 0,
      fn: 'sum' as const,
      columns: [1],
      replace: true,
      pageBreaks: false,
      summaryBelow: true,
    };
    applySubtotals(store, listRange, choice);
    const value = (row: number, col: number) => getValue(sheet(store), row, col);
    expect([value(3, 0), value(3, 1)]).toEqual(['East Total', 3]);
    expect([value(5, 0), value(5, 1)]).toEqual(['West Total', 4]);
    expect([value(6, 0), value(6, 1)]).toEqual(['Grand Total', 7]);
    const label = getCell(sheet(store), 3, 0)?.style;
    expect(getStyle(store.getState().engine.workbook.styles, label).bold).toBe(true);
    expect(sheet(store).outline?.rows.get(1)).toBe(2);
    expect(sheet(store).outline?.rows.get(3)).toBe(1);
    expect(store.getState().selection.ranges[0]).toEqual({ ...listRange, bottom: 6 });

    // Again with Replace: the old totals go first, so nothing doubles up.
    applySubtotals(store, { ...listRange, bottom: 6 }, choice);
    expect(value(6, 0)).toBe('Grand Total');
    expect(value(7, 0)).toBeNull();

    removeAllSubtotals(store, { ...listRange, bottom: 6 });
    expect(value(3, 0)).toBe('West');
    expect(value(4, 0)).toBeNull();
    expect(sheet(store).outline).toBeUndefined();
    store.getState().undo();
    expect(value(6, 0)).toBe('Grand Total');
  });
});
