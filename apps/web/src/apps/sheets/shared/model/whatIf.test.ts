import { describe, expect, it } from 'vitest';

import { dataTableAt, tableFormula } from './whatIf';

describe('dataTableAt', () => {
  it('finds the data table whose results cover a cell', () => {
    const table = { range: { top: 1, left: 1, bottom: 4, right: 2 }, colInput: { row: 0, col: 5 } };
    expect(dataTableAt([table], 4, 2)).toBe(table);
    expect(dataTableAt([table], 0, 1)).toBeUndefined();
    expect(dataTableAt(undefined, 1, 1)).toBeUndefined();
  });
});

describe('tableFormula', () => {
  it('writes TABLE with a blank for the missing input', () => {
    const range = { top: 1, left: 1, bottom: 2, right: 2 };
    expect(tableFormula({ range, colInput: { row: 0, col: 0 } })).toBe('{=TABLE(,A1)}');
    expect(
      tableFormula({ range, rowInput: { row: 0, col: 1 }, colInput: { row: 0, col: 0 } }),
    ).toBe('{=TABLE(B1,A1)}');
  });
});
