import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from '../model/address';
import { cellError } from '../model/values';
import { createWorkbook, sheetById } from '../model/workbook';

import { Engine } from './engine';
import { changedNames, setupEngine } from './engineTestUtils';

const SPILL = cellError('#SPILL!');

describe('Engine spills', () => {
  it('spills an array into the cells below and beside it', () => {
    const { set, get, workbook } = setupEngine();
    const changes = set('A1', '=SEQUENCE(2,3)');
    expect([get('A1'), get('B1'), get('C1'), get('A2'), get('C2')]).toEqual([1, 2, 3, 4, 6]);
    expect(changedNames(changes)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    const sheet = sheetById(workbook, 1);
    expect(sheet?.cells.get(0)?.get(0)?.spill).toEqual({ rows: 2, cols: 3 });
    expect(sheet?.cells.get(1)?.get(2)?.spillFrom).toEqual({ row: 0, col: 0 });
  });

  it('grows and shrinks with its result, emptying cells it leaves', () => {
    const { set, get, workbook } = setupEngine();
    set('B1', 3);
    set('A1', '=SEQUENCE(B1)');
    expect(get('A3')).toBe(3);
    set('B1', 5);
    expect(get('A5')).toBe(5);
    const changes = set('B1', 2);
    expect([get('A2'), get('A3'), get('A5')]).toEqual([2, null, null]);
    expect(changedNames(changes)).toEqual(['A3', 'A4', 'A5', 'B1']);
    expect(sheetById(workbook, 1)?.cells.get(4)).toBeUndefined();
  });

  it('shows #SPILL! when something is in the way, and spills once it is cleared', () => {
    const { set, get } = setupEngine();
    set('A3', 'x');
    set('A1', '=SEQUENCE(3)');
    expect(get('A1')).toBe(SPILL);
    expect(get('A2')).toBe(null);
    set('A3', null);
    expect([get('A1'), get('A2'), get('A3')]).toEqual([1, 2, 3]);
  });

  it('is blocked by typing into it, and freed again', () => {
    const { set, get } = setupEngine();
    set('A1', '=SEQUENCE(3)');
    const changes = set('A2', 7);
    expect([get('A1'), get('A2'), get('A3')]).toEqual([SPILL, 7, null]);
    expect(changedNames(changes)).toEqual(['A1', 'A2', 'A3']);
    set('A2', null);
    expect([get('A1'), get('A2'), get('A3')]).toEqual([1, 2, 3]);
  });

  it('ignores deleting a spilled value', () => {
    const { set, get, engine, range } = setupEngine();
    set('A1', '=SEQUENCE(3)');
    expect(changedNames(set('A2', null))).toEqual([]);
    engine.clearCells(1, range('A2:A3'));
    expect(get('A3')).toBe(3);
    engine.clearCells(1, range('A1:A3'));
    expect([get('A1'), get('A2'), get('A3')]).toEqual([null, null, null]);
  });

  it('is blocked by another spill and by merged cells', () => {
    const { set, get, workbook } = setupEngine();
    set('A3', '=SEQUENCE(1,2)');
    set('A1', '=SEQUENCE(3)');
    expect(get('A1')).toBe(SPILL);
    set('A3', null);
    expect(get('A3')).toBe(3);
    sheetById(workbook, 1)?.merges.push({ top: 0, left: 5, bottom: 1, right: 5 });
    set('E1', '=SEQUENCE(1,2)');
    expect(get('E1')).toBe(SPILL);
  });

  it('shows #SPILL! when it would run off the sheet', () => {
    const { set, get } = setupEngine();
    set(`A${String(MAX_ROWS - 1)}`, '=SEQUENCE(3)');
    expect(get(`A${String(MAX_ROWS - 1)}`)).toBe(SPILL);
  });

  it('reads the whole spill with A1#, following its size', () => {
    const { set, get } = setupEngine();
    set('B1', 3);
    set('A1', '=SEQUENCE(B1)');
    set('C1', '=SUM(A1#)');
    set('D1', '=COUNT(A1#)');
    expect([get('C1'), get('D1')]).toEqual([6, 3]);
    set('B1', 4);
    expect([get('C1'), get('D1')]).toEqual([10, 4]);
    set('A3', 'x');
    expect([get('C1'), get('D1')]).toEqual([SPILL, 0]);
    set('E1', '=SUM(B1#)');
    expect(get('E1')).toBe(cellError('#REF!'));
  });

  it('recalculates formulas reading spilled cells, in the same pass', () => {
    const { set, get } = setupEngine();
    set('C1', '=A3*10');
    set('C2', '=SUM(A1:A5)');
    set('B1', 2);
    set('A1', '=SEQUENCE(B1)');
    expect([get('C1'), get('C2')]).toEqual([0, 3]);
    set('B1', 3);
    expect([get('C1'), get('C2')]).toEqual([30, 6]);
    set('B1', 1);
    expect([get('C1'), get('C2'), get('A1')]).toEqual([0, 1, 1]);
  });

  it('spills from the result of a spill', () => {
    const { set, get } = setupEngine();
    set('A1', '=SEQUENCE(3)');
    set('B1', '=A1#*2');
    expect([get('B1'), get('B2'), get('B3')]).toEqual([2, 4, 6]);
    set('A1', '=SEQUENCE(4)');
    expect(get('B4')).toBe(8);
  });

  it('empties its cells when the formula is replaced', () => {
    const { set, get } = setupEngine();
    set('A1', '=SEQUENCE(3)');
    const changes = set('A1', 5);
    expect([get('A1'), get('A2'), get('A3')]).toEqual([5, null, null]);
    expect(changedNames(changes)).toEqual(['A1', 'A2', 'A3']);
  });

  it('keeps a saved spill when a workbook opens, and works out a blocked one again', () => {
    const workbook = createWorkbook();
    const sheet = sheetById(workbook, 1);
    if (!sheet) throw new Error('no sheet');
    sheet.cells.set(
      0,
      new Map([[0, { formula: 'SEQUENCE(2)', value: 1, spill: { rows: 2, cols: 1 } }]]),
    );
    sheet.cells.set(1, new Map([[0, { value: 2, spillFrom: { row: 0, col: 0 } }]]));
    sheet.cells.get(0)?.set(2, { formula: 'SEQUENCE(2)', value: SPILL });
    const engine = new Engine(workbook, { now: () => 0 });
    expect(engine.getValue(1, 1, 2)).toBe(2);
    // Typing into the saved spill blocks it: the engine knew where it went.
    engine.setCell(1, 1, 0, 'x');
    expect(engine.getValue(1, 0, 0)).toBe(SPILL);
  });
});
