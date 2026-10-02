import { describe, expect, it } from 'vitest';

import { cellRange } from '../model/address';

import type { EditState } from './edit';
import { startEdit } from './editing';
import { cycleReference, pointAt, pointByKey, pointSpot, toggleAbsolute } from './pointing';
import { cellSelection } from './selection';
import { createSheetsStore } from './store';

const keys = (key: string, mods: { shiftKey?: boolean; ctrlKey?: boolean } = {}) => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

function editing(text: string, caret = text.length): EditState {
  return {
    mode: 'enter',
    sheetId: 1,
    row: 0,
    col: 0,
    text,
    selStart: caret,
    selEnd: caret,
    where: 'cell',
    pointing: null,
  };
}

describe('pointSpot', () => {
  it('finds a place for a reference after an operator, a parenthesis or a separator', () => {
    expect(pointSpot(editing('='))).toEqual({ start: 1, end: 1 });
    expect(pointSpot(editing('=SUM('))).toEqual({ start: 5, end: 5 });
    expect(pointSpot(editing('=A1+ '))).toEqual({ start: 5, end: 5 });
    expect(pointSpot(editing('=SUM()', 5))).toEqual({ start: 5, end: 5 });
    expect(pointSpot(editing('=A1'))).toBeNull();
    expect(pointSpot(editing('="a,'))).toBeNull();
    expect(pointSpot(editing('hello+'))).toBeNull();
  });
});

describe('pointing', () => {
  it('puts the reference in, replaces it as it moves, and grows it with Shift', () => {
    const store = createSheetsStore();
    store.getState().select(cellSelection(4, 2));
    startEdit(store, { text: '=SUM(' });
    expect(pointByKey(store, keys('ArrowUp'))).toBe(true);
    expect(store.getState().edit).toMatchObject({ text: '=SUM(C4', mode: 'point' });
    pointByKey(store, keys('ArrowUp'));
    expect(store.getState().edit?.text).toBe('=SUM(C3');
    pointByKey(store, keys('ArrowRight', { shiftKey: true }));
    pointByKey(store, keys('ArrowDown', { shiftKey: true }));
    expect(store.getState().edit?.text).toBe('=SUM(C3:D4');
    expect(store.getState().selection.active).toEqual({ row: 4, col: 2 });
  });

  it('adds another argument with a comma, and leaves Edit mode to the caret', () => {
    const store = createSheetsStore();
    startEdit(store, { text: '=SUM(' });
    pointAt(store, cellRange(1, 1), { row: 1, col: 1 });
    pointAt(store, cellRange(2, 2), { row: 2, col: 2 }, { add: true });
    expect(store.getState().edit?.text).toBe('=SUM(B2,C3');
    startEdit(store, { text: '=', mode: 'edit' });
    expect(pointByKey(store, keys('ArrowDown'))).toBe(false);
  });
});

describe('F4', () => {
  it("cycles a reference through Excel's four $ arrangements", () => {
    const steps = ['=A1+1', '=$A$1+1', '=A$1+1', '=$A1+1', '=A1+1'];
    let text = steps[0] ?? '';
    for (const expected of steps.slice(1)) {
      text = cycleReference(text, 2)?.text ?? '';
      expect(text).toBe(expected);
    }
    expect(cycleReference('=Sheet2!B2:C3', 13)?.text).toBe('=Sheet2!$B$2:$C$3');
    expect(cycleReference('=1+2', 2)).toBeNull();
  });

  it('moves the caret to the end of the reference it changed', () => {
    const store = createSheetsStore();
    startEdit(store, { text: '=B2*2', caret: 3 });
    expect(toggleAbsolute(store)).toBe(true);
    expect(store.getState().edit).toMatchObject({ text: '=$B$2*2', selStart: 5 });
  });
});
