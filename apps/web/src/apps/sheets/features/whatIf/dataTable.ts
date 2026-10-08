import type { CellAddress } from '../../shared/engine/engine';
import { rangeContains, type CellRef, type RangeRef } from '../../shared/model/address';
import type { CellValue } from '../../shared/model/values';
import type { DataTable } from '../../shared/model/whatIf';

import type { WhatIfHost } from './host';

/** Excel's refusals of the Data Table dialog. */
export const INPUT_NOT_VALID = 'Input cell reference is not valid.';
export const SELECTION_NOT_VALID =
  'Select the whole table, its input values and formulas included.';

/** The table a selection makes: its results, all but the top row and left column. */
export function tableOf(
  selection: RangeRef,
  rowInput: CellRef | undefined,
  colInput: CellRef | undefined,
): DataTable | string {
  if (selection.bottom === selection.top || selection.right === selection.left)
    return SELECTION_NOT_VALID;
  if (!rowInput && !colInput) return INPUT_NOT_VALID;
  if ([rowInput, colInput].some((cell) => cell && rangeContains(selection, cell.row, cell.col)))
    return INPUT_NOT_VALID;
  const range = { ...selection, top: selection.top + 1, left: selection.left + 1 };
  return { range, ...(rowInput && { rowInput }), ...(colInput && { colInput }) };
}

/**
 * Works out a table's results, a row of values per row of its range: each
 * result cell puts the value at the head of its column into the row input
 * cell and the value at the start of its row into the column input cell,
 * then reads its formula, which is at the top-left corner of a
 * two-variable table, at the head of its column when the values run down
 * (a column input only), and at the start of its row when they run across.
 * The input cells get back what they held.
 */
export function tableResults(host: WhatIfHost, sheetId: number, table: DataTable): CellValue[][] {
  const { range, rowInput, colInput } = table;
  const at = (row: number, col: number): CellAddress => ({ sheetId, row, col });
  const inputs = [rowInput, colInput].flatMap((cell) => (cell ? [at(cell.row, cell.col)] : []));
  const originals = inputs.map((cell) => host.getInput(cell));
  const formulaAt = (row: number, col: number) =>
    rowInput && colInput
      ? at(range.top - 1, range.left - 1)
      : colInput
        ? at(range.top - 1, col)
        : at(row, range.left - 1);
  const results: CellValue[][] = [];
  try {
    for (let row = range.top; row <= range.bottom; row++) {
      const line: CellValue[] = [];
      for (let col = range.left; col <= range.right; col++) {
        if (rowInput)
          host.setInput(at(rowInput.row, rowInput.col), host.getValue(at(range.top - 1, col)));
        if (colInput)
          host.setInput(at(colInput.row, colInput.col), host.getValue(at(row, range.left - 1)));
        host.recalc();
        line.push(host.getValue(formulaAt(row, col)));
      }
      results.push(line);
    }
  } finally {
    inputs.forEach((cell, index) => host.setInput(cell, originals[index] ?? null));
    host.recalc();
  }
  return results;
}
