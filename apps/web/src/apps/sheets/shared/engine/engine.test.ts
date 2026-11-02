import { describe, expect, it } from 'vitest';

import { putCell } from '../model/cells';
import { createWorkbook } from '../model/workbook';
import { cellError } from '../model/values';

import { Engine } from './engine';
import { changedNames, setupEngine } from './engineTestUtils';
import type { Scalar } from './calcValues';
import { registerFunctions } from './functions/registry';

/** Calls of T_COUNTED, to see which formulas recalculate. */
const calls: string[] = [];
registerFunctions([
  {
    name: 'T_COUNTED',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: (args) => {
      const [label, value] = args as Scalar[];
      calls.push(typeof label === 'string' ? label : '');
      return value ?? null;
    },
  },
]);

describe('Engine', () => {
  it('calculates formulas as they are entered and as their inputs change', () => {
    const { set, get } = setupEngine();
    set('A1', 2);
    set('A2', '=A1*10');
    expect(get('A2')).toBe(20);
    const changes = set('A1', 3);
    expect(get('A2')).toBe(30);
    expect(changedNames(changes)).toEqual(['A1', 'A2']);
  });

  it('answers GETPIVOTDATA from the pivotData option', () => {
    const engine = new Engine(createWorkbook(), {
      pivotData: ({ dataField, pairs }) =>
        dataField === 'Sum of Sales' ? pairs.length : undefined,
    });
    engine.setCell(1, 0, 0, { formula: 'GETPIVOTDATA("Sum of Sales",C3,"Region","East")' });
    engine.setCell(1, 1, 0, { formula: 'GETPIVOTDATA("Qty",C3)' });
    expect(engine.getValue(1, 0, 0)).toBe(1);
    expect(engine.getValue(1, 1, 0)).toEqual(cellError('#REF!'));
  });

  it('stores formulas in canonical form', () => {
    const { set, engine } = setupEngine();
    set('A1', '=sum( a2 , 1)');
    expect(engine.getFormula(1, 0, 0)).toBe('=SUM(A2,1)');
    expect(engine.workbook.sheets[0]?.cells.get(0)?.get(0)?.formula).toBe('SUM(A2,1)');
  });

  it('keeps a formula it cannot read as typed, showing #NAME?', () => {
    const { set, get, engine } = setupEngine();
    set('A1', '=SUM(1,');
    expect(get('A1')).toBe(cellError('#NAME?'));
    expect(engine.getFormula(1, 0, 0)).toBe('=SUM(1,');
  });

  it('calculates in dependency order whatever order cells are entered in', () => {
    const { set, get, engine } = setupEngine();
    engine.batch(() => {
      set('A4', '=A3+1');
      set('A3', '=A2+1');
      set('A2', '=A1+1');
      set('A1', 1);
    });
    expect(get('A4')).toBe(4);
  });

  it('recalculates only the formulas a change affects', () => {
    const { set } = setupEngine();
    set('A1', 1);
    set('B1', 1);
    set('A2', '=T_COUNTED("a",A1)');
    set('B2', '=T_COUNTED("b",B1)');
    set('B3', '=T_COUNTED("b3",SUM(B1:B2))');
    calls.length = 0;
    set('B1', 5);
    expect(calls.sort()).toEqual(['b', 'b3']);
    calls.length = 0;
    set('C1', 5);
    expect(calls).toEqual([]);
  });

  it('follows ranges, whole columns and other sheets', () => {
    const { set, get } = setupEngine();
    set('A1', '=SUM(B:B)');
    set('A2', '=SUM(Sheet2!A1:A3)');
    set('A3', '=SUM(Sheet1:Sheet2!C1)');
    set('B500000', 7);
    set('Sheet2!A2', 5);
    set('C1', 1);
    set('Sheet2!C1', 2);
    expect([get('A1'), get('A2'), get('A3')]).toEqual([7, 5, 3]);
    set('B500000', null);
    expect(get('A1')).toBe(0);
  });

  it('follows ranges known only when calculated', () => {
    const { set, get } = setupEngine();
    set('B1', '=SUM(A1:INDEX(A:A,3))');
    set('A1', 1);
    set('A3', '=A2*2');
    set('A2', 10);
    expect(get('B1')).toBe(31);
  });

  it('reports cells whose recalculated value did not change as unchanged', () => {
    const { set } = setupEngine();
    set('A1', 1);
    set('A2', '=A1>0');
    expect(changedNames(set('A1', 2))).toEqual(['A1']);
  });

  it('recalculates volatile formulas on every change', () => {
    let n = 0;
    const { set, get } = setupEngine({ random: () => (n++ % 10) / 10 });
    set('A1', '=RAND()');
    const first = get('A1');
    set('Z9', 1);
    expect(get('A1')).not.toBe(first);
  });

  it('uses defined names and recalculates when they change', () => {
    const { set, get, engine } = setupEngine();
    set('B1', 10);
    set('B2', 20);
    set('A1', '=Rate*2');
    expect(get('A1')).toBe(cellError('#NAME?'));
    engine.defineName({ name: 'Rate', formula: '=Sheet1!$B$1' });
    expect(get('A1')).toBe(20);
    set('B1', 11);
    expect(get('A1')).toBe(22);
    engine.defineName({ name: 'Rate', formula: 'Sheet1!$B$2' });
    expect(get('A1')).toBe(40);
    engine.deleteName('Rate');
    expect(get('A1')).toBe(cellError('#NAME?'));
  });

  it('runs a batch of edits as one recalculation', () => {
    const { set, engine } = setupEngine();
    set('A2', '=T_COUNTED("a",A1)');
    calls.length = 0;
    const changes = engine.batch(() => {
      expect(set('A1', 1).cells).toEqual([]);
      set('A1', 2);
    });
    expect(calls).toEqual(['a']);
    expect(changedNames(changes)).toEqual(['A1', 'A2']);
  });

  it('clears contents and keeps formatting', () => {
    const { set, get, engine, workbook, range } = setupEngine();
    set('A1', 1);
    set('A2', '=A1');
    workbook.sheets[0]?.cells.get(0)?.set(0, { value: 1, style: 3 });
    set('B1', '=SUM(A1:A2)');
    const changes = engine.clearCells(1, range('A1:A2'));
    expect(get('B1')).toBe(0);
    expect(workbook.sheets[0]?.cells.get(0)?.get(0)).toEqual({ value: null, style: 3 });
    expect(workbook.sheets[0]?.cells.get(1)?.get(0)).toBeUndefined();
    expect(changedNames(changes)).toEqual(['A1', 'A2', 'B1']);
  });

  it('traces precedents and dependents', () => {
    const { set, engine } = setupEngine();
    set('C1', '=A1+SUM(B1:B3)');
    set('C2', '=A1');
    expect(engine.precedents(1, 0, 2)).toEqual([
      { sheetId: 1, top: 0, left: 0, bottom: 0, right: 0 },
      { sheetId: 1, top: 0, left: 1, bottom: 2, right: 1 },
    ]);
    expect(engine.dependents(1, 0, 0)).toEqual([
      { sheetId: 1, row: 0, col: 2 },
      { sheetId: 1, row: 1, col: 2 },
    ]);
    expect(engine.dependents(1, 1, 1)).toEqual([{ sheetId: 1, row: 0, col: 2 }]);
  });

  it('recalculates SUBTOTAL as rows are filtered or hidden by hand', () => {
    const { engine, workbook, set, get } = setupEngine();
    for (const [a1, value] of [
      ['A1', 1],
      ['A2', 10],
      ['A3', 100],
    ] as const)
      set(a1, value);
    set('B1', '=SUBTOTAL(9,A1:A3)');
    set('B2', '=SUBTOTAL(109,A1:A3)');
    set('B3', '=AGGREGATE(9,5,A1:A3)');
    set('B4', '=SUM(A1:A3)');
    const sheet = workbook.sheets[0]!;
    sheet.hiddenRows.add(1);
    sheet.filteredRows = new Set([1]);
    sheet.hiddenRows.add(2);
    expect(engine.rowsHidden().cells.length).toBe(3);
    expect([get('B1'), get('B2'), get('B3'), get('B4')]).toEqual([101, 1, 1, 111]);
    sheet.hiddenRows.clear();
    sheet.filteredRows.clear();
    engine.rowsHidden();
    expect([get('B1'), get('B2'), get('B3')]).toEqual([111, 111, 111]);
  });

  it('moves filtered rows with inserted and deleted rows', () => {
    const { engine, workbook } = setupEngine();
    const sheet = workbook.sheets[0]!;
    sheet.filteredRows = new Set([3, 6]);
    engine.insertRows(1, 4, 2);
    expect([...sheet.filteredRows]).toEqual([3, 8]);
    engine.deleteRows(1, 3, 1);
    expect([...sheet.filteredRows]).toEqual([7]);
  });

  describe('circular references', () => {
    it('gives every cell of a loop 0 and reports it', () => {
      const { set, get, engine } = setupEngine();
      set('A1', 5);
      set('B1', '=B3+A1');
      set('B2', '=B1*2');
      const changes = set('B3', '=B2+1');
      expect([get('B1'), get('B2'), get('B3')]).toEqual([0, 0, 0]);
      expect(changedNames({ cells: changes.circular, circular: [] })).toEqual(['B1', 'B2', 'B3']);
      expect(engine.circularReferences()).toHaveLength(3);
    });

    it('calculates what depends on a loop from its 0s', () => {
      const { set, get } = setupEngine();
      set('A1', '=A1+1');
      set('C1', '=A1+10');
      expect([get('A1'), get('C1')]).toEqual([0, 10]);
    });

    it('finds loops through ranges and names', () => {
      const { set, get, engine } = setupEngine();
      engine.defineName({ name: 'Total', formula: 'Sheet1!$A$10' });
      set('A1', 1);
      set('A10', '=SUM(A1:A9)');
      set('A5', '=Total/2');
      expect(get('A10')).toBe(0);
      expect(engine.circularReferences()).toHaveLength(2);
    });

    it('stops reporting a loop once it is broken', () => {
      const { set, get, engine } = setupEngine();
      set('A1', '=A2');
      set('A2', '=A1');
      expect(engine.circularReferences()).toHaveLength(2);
      set('A2', 7);
      expect(get('A1')).toBe(7);
      expect(engine.circularReferences()).toEqual([]);
    });

    it('is not a loop when the formula never reads itself', () => {
      const { set, get, engine } = setupEngine();
      set('A1', '=IF(FALSE,A1,3)');
      expect(get('A1')).toBe(3);
      expect(engine.circularReferences()).toEqual([]);
    });

    it('iterates a loop up to Maximum Iterations', () => {
      const { set, get, engine } = setupEngine();
      engine.setCalcSettings({ iterate: true, maxIterations: 100 });
      const changes = set('A1', '=A1+1');
      expect(get('A1')).toBe(100);
      expect(changes.circular).toEqual([]);
      set('Z1', 1);
      expect(get('A1')).toBe(200);
    });

    it('iterates until values move less than Maximum Change', () => {
      const { set, get, engine } = setupEngine();
      engine.setCalcSettings({ iterate: true, maxIterations: 1000, maxChange: 1e-9 });
      set('B1', '=A1');
      set('A1', '=B1/2+1');
      expect(get('A1')).toBeCloseTo(2, 8);
      set('C1', '=A1*10');
      expect(get('C1')).toBeCloseTo(20, 7);
    });
  });

  describe('Manual mode', () => {
    it('marks formulas for F9 instead of calculating', () => {
      const { set, get, engine } = setupEngine();
      engine.setCalcSettings({ mode: 'manual' });
      set('A1', 1);
      set('A2', '=A1+1');
      expect(get('A2')).toBe(2);
      set('A1', 5);
      expect(get('A2')).toBe(2);
      expect(engine.needsCalculation).toBe(true);
      expect(changedNames(engine.calculate())).toEqual(['A2']);
      expect(get('A2')).toBe(6);
      expect(engine.needsCalculation).toBe(false);
    });

    it('calculates a formula just entered from the values as they stand', () => {
      const { set, get, engine } = setupEngine();
      set('A1', 1);
      set('A2', '=A1+1');
      engine.setCalcSettings({ mode: 'manual' });
      set('A1', 5);
      set('A3', '=A2*10');
      expect(get('A3')).toBe(20);
    });

    it('calculates one sheet with Shift+F9', () => {
      const { set, get, engine } = setupEngine();
      engine.setCalcSettings({ mode: 'manual' });
      set('A1', 1);
      set('A2', '=A1+1');
      set('Sheet2!A2', '=Sheet1!A1+1');
      set('A1', 5);
      engine.calculateSheet(2);
      expect([get('A2'), get('Sheet2!A2')]).toEqual([2, 6]);
    });

    it('calculates what waits on switching back to Automatic', () => {
      const { set, get, engine } = setupEngine();
      engine.setCalcSettings({ mode: 'manual' });
      set('A1', 1);
      set('A2', '=A1+1');
      set('A1', 5);
      engine.setCalcSettings({ mode: 'auto' });
      expect(get('A2')).toBe(6);
    });
  });

  describe('opening a workbook', () => {
    it('trusts saved values until a full calculation', () => {
      const workbook = createWorkbook();
      const sheet = workbook.sheets[0];
      if (!sheet) throw new Error('no sheet');
      putCell(sheet, 0, 0, { value: 2 });
      putCell(sheet, 1, 0, { formula: 'A1*2', value: 99 });
      const engine = new Engine(workbook);
      expect(engine.getValue(1, 1, 0)).toBe(99);
      engine.setCell(1, 0, 0, 3);
      expect(engine.getValue(1, 1, 0)).toBe(6);
      putCell(sheet, 2, 0, { formula: 'A2+1', value: 0 });
      expect(changedNames(new Engine(workbook).calculateFull())).toEqual(['A3']);
    });
  });

  // Building the sheets takes a while when the whole suite runs at once; only the timed parts are asserted.
  describe('performance', { timeout: 30_000 }, () => {
    it('recalculates a chain of 50,000 formulas', () => {
      const { engine } = setupEngine();
      const N = 50_000;
      engine.batch(() => {
        engine.setCell(1, 0, 0, 1);
        for (let row = 1; row < N; row++)
          engine.setCell(1, row, 0, { formula: `A${String(row)}+1` });
      });
      expect(engine.getValue(1, N - 1, 0)).toBe(N);
      const start = performance.now();
      const changes = engine.setCell(1, 0, 0, 2);
      const elapsed = performance.now() - start;
      expect(engine.getValue(1, N - 1, 0)).toBe(N + 1);
      expect(changes.cells).toHaveLength(N);
      expect(elapsed).toBeLessThan(1000);
    });

    it('recalculates 100,000 formulas feeding a SUM', () => {
      const { engine } = setupEngine();
      const N = 100_000;
      engine.batch(() => {
        for (let row = 0; row < N; row++) {
          engine.setCell(1, row, 0, row);
          engine.setCell(1, row, 1, { formula: `A${String(row + 1)}*2` });
        }
        engine.setCell(1, 0, 2, { formula: 'SUM(B:B)' });
      });
      expect(engine.getValue(1, 0, 2)).toBe(N * (N - 1));
      let start = performance.now();
      engine.setCell(1, 5, 0, 1005);
      expect(performance.now() - start).toBeLessThan(500);
      expect(engine.getValue(1, 0, 2)).toBe(N * (N - 1) + 2000);
      start = performance.now();
      engine.calculateFull();
      expect(performance.now() - start).toBeLessThan(1000);
      expect(engine.getValue(1, 0, 2)).toBe(N * (N - 1) + 2000);
    });
  });
});

describe('Engine.evaluate', () => {
  it('works out a formula at any cell, shifting its relative references', () => {
    const { engine, set } = setupEngine();
    set('A1', 3);
    set('A3', 9);
    set('B1', '=A1*2');
    expect(engine.evaluate(1, 'A1>5', { row: 0, col: 0 })).toBe(false);
    expect(engine.evaluate(1, '=A1>5', { row: 2, col: 0 }, { row: 0, col: 0 })).toBe(true);
    expect(engine.evaluate(1, '$A$1+B1', { row: 1, col: 3 }, { row: 0, col: 3 })).toBe(3);
    expect(engine.evaluate(1, 'B1', { row: 0, col: 0 })).toBe(6);
  });

  it('gives ranges and arrays as rows, and #NAME? for what it cannot read', () => {
    const { engine, set } = setupEngine();
    set('A1', 1);
    set('B2', 'x');
    expect(engine.evaluate(1, 'A1:B2', { row: 0, col: 0 })).toEqual([
      [1, null],
      [null, 'x'],
    ]);
    expect(engine.evaluate(1, '{1,2;3,4}', { row: 0, col: 0 })).toEqual([
      [1, 2],
      [3, 4],
    ]);
    expect(engine.evaluate(1, 'A1:A1', { row: 0, col: 0 })).toBe(1);
    expect(engine.evaluate(1, '=SUM(', { row: 0, col: 0 })).toEqual(cellError('#NAME?'));
  });
});
