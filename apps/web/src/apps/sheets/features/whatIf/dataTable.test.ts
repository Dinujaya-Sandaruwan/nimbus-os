import { describe, expect, it } from 'vitest';

import { setupEngine } from '../../shared/engine/engineTestUtils';

import { INPUT_NOT_VALID, SELECTION_NOT_VALID, tableOf, tableResults } from './dataTable';
import { engineHost } from './host';

const box = (top: number, left: number, bottom: number, right: number) => ({
  top,
  left,
  bottom,
  right,
});

describe('tableOf', () => {
  it('leaves out the top row and left column', () => {
    expect(tableOf(box(2, 0, 5, 1), undefined, { row: 0, col: 0 })).toEqual({
      range: box(3, 1, 5, 1),
      colInput: { row: 0, col: 0 },
    });
  });

  it('refuses a single row or column, no input, or an input inside the table', () => {
    expect(tableOf(box(2, 0, 2, 3), { row: 0, col: 0 }, undefined)).toBe(SELECTION_NOT_VALID);
    expect(tableOf(box(2, 0, 4, 3), undefined, undefined)).toBe(INPUT_NOT_VALID);
    expect(tableOf(box(2, 0, 4, 3), { row: 3, col: 1 }, undefined)).toBe(INPUT_NOT_VALID);
  });
});

describe('tableResults', () => {
  it('runs values down a column through formulas along the top', () => {
    const { engine, set, get } = setupEngine();
    set('A1', 1);
    set('B3', '=A1*10');
    set('C3', '=A1+1');
    set('A4', 2);
    set('A5', 3);
    const results = tableResults(engineHost(engine), 1, {
      range: box(3, 1, 4, 2),
      colInput: { row: 0, col: 0 },
    });
    expect(results).toEqual([
      [20, 3],
      [30, 4],
    ]);
    expect(get('A1')).toBe(1);
    expect(get('B3')).toBe(10);
  });

  it('runs values along a row through formulas down the left', () => {
    const { engine, set } = setupEngine();
    set('A1', 1);
    set('C2', 5);
    set('D2', 6);
    set('B3', '=A1*2');
    const results = tableResults(engineHost(engine), 1, {
      range: box(2, 2, 2, 3),
      rowInput: { row: 0, col: 0 },
    });
    expect(results).toEqual([[10, 12]]);
  });

  it('crosses two inputs through the corner formula', () => {
    const { engine, set, get } = setupEngine();
    set('A1', 1);
    set('B1', 1);
    set('C3', '=A1*B1');
    set('D3', 2);
    set('E3', 3);
    set('C4', 4);
    set('C5', 5);
    const results = tableResults(engineHost(engine), 1, {
      range: box(3, 3, 4, 4),
      rowInput: { row: 0, col: 0 },
      colInput: { row: 0, col: 1 },
    });
    expect(results).toEqual([
      [8, 12],
      [10, 15],
    ]);
    expect(get('C3')).toBe(1);
  });
});
