import type { CellAddress, CellInput, Changes, Engine } from '../../shared/engine/engine';
import type { CellValue } from '../../shared/model/values';

/**
 * What What-If Analysis needs of a workbook: read a cell, put something in
 * it, and work the formulas out again. Goal Seek, data tables and
 * scenarios try values in input cells through this, then put back what
 * was there.
 */
export interface WhatIfHost {
  getValue(cell: CellAddress): CellValue;
  /** What a cell holds: its formula, or its constant (null when empty). */
  getInput(cell: CellAddress): CellInput;
  setInput(cell: CellAddress, input: CellInput): void;
  /** Brings every formula up to date, whatever the calculation mode. */
  recalc(): void;
}

/** A host over the formula engine; `onChanges` hears of every change, for redrawing. */
export function engineHost(engine: Engine, onChanges?: (changes: Changes) => void): WhatIfHost {
  return {
    getValue: ({ sheetId, row, col }) => engine.getValue(sheetId, row, col),
    getInput: ({ sheetId, row, col }) => {
      const formula = engine.getFormula(sheetId, row, col);
      return formula === undefined ? engine.getValue(sheetId, row, col) : { formula };
    },
    setInput: ({ sheetId, row, col }, input) => {
      const changes = engine.setCell(sheetId, row, col, input);
      onChanges?.(changes);
    },
    recalc: () => {
      if (engine.workbook.calc.mode !== 'manual') return;
      const changes = engine.calculate();
      onChanges?.(changes);
    },
  };
}

/** Whether a cell holds a formula. */
export function hasFormula(host: WhatIfHost, cell: CellAddress): boolean {
  const input = host.getInput(cell);
  return input !== null && typeof input === 'object' && 'formula' in input;
}
