import type { RangeRef } from '../model/address';
import { forEachCellIn, getCell, isEmptyCell, putCell, removeCell } from '../model/cells';
import {
  createWorkbook,
  isValidName,
  type CalcSettings,
  type DefinedName,
  type Workbook,
} from '../model/workbook';
import { cellError, type CellValue } from '../model/values';

import type { Area } from './calcValues';
import { Calculator, type CalcOptions } from './calc';
import { cellKey, extractDeps, keyCol, keyRow, keySheet } from './deps';
import './functions/index';
import { DependencyGraph } from './graph';
import { parseFormula } from './parser';
import { printFormula } from './printer';

/** A cell of a workbook. */
export interface CellAddress {
  sheetId: number;
  row: number;
  col: number;
}

/** What a change did, for the UI to redraw. */
export interface Changes {
  /** Cells whose value changed, edited or recalculated. */
  cells: CellAddress[];
  /**
   * Formulas found in a circular reference while calculating, with
   * iteration off: they show 0, and Excel warns about them.
   */
  circular: CellAddress[];
}

/** What can be put in a cell: a constant (null clears it) or a formula, with or without `=`. */
export type CellInput = CellValue | { formula: string };

export type EngineOptions = CalcOptions;

const NAME = cellError('#NAME?');
const SPILL = cellError('#SPILL!');

function address(key: number): CellAddress {
  return { sheetId: keySheet(key), row: keyRow(key), col: keyCol(key) };
}

/**
 * The formula engine: owns a Workbook's cells, names and sheets while it is
 * open, keeps every formula's value up to date as they change, and says
 * which cells changed.
 *
 * Edits recalculate straight away in Automatic mode, only what they affect
 * (plus volatile formulas, as in Excel). Wrap several edits in `batch` to
 * recalculate once. In Manual mode edits only mark formulas for
 * `calculate()` (F9), except that a formula just entered is calculated
 * from the values as they stand.
 *
 * Opening a workbook trusts the values saved with its formulas; call
 * `calculateFull()` to work everything out afresh.
 */
export class Engine {
  readonly workbook: Workbook;
  private readonly graph = new DependencyGraph();
  private readonly calc: Calculator;
  private batchDepth = 0;

  constructor(workbook: Workbook = createWorkbook(), options: EngineOptions = {}) {
    this.workbook = workbook;
    this.calc = new Calculator(workbook, this.graph, options);
    this.rebuild();
    for (const key of this.graph.volatiles) this.calc.markFormula(key);
    this.finish();
  }

  // ---- Reading ----

  getValue(sheetId: number, row: number, col: number): CellValue {
    return this.calc.sheet(sheetId)?.cells.get(row)?.get(col)?.value ?? null;
  }

  /** A cell's formula with its leading `=`, or undefined for a constant or empty cell. */
  getFormula(sheetId: number, row: number, col: number): string | undefined {
    const formula = this.calc.sheet(sheetId)?.cells.get(row)?.get(col)?.formula;
    return formula === undefined ? undefined : `=${formula}`;
  }

  /** Whether some formulas wait for `calculate()` (Manual mode's "Calculate" in the status bar). */
  get needsCalculation(): boolean {
    return this.calc.dirty.size > 0;
  }

  /**
   * The formulas in circular references, as last calculated with iteration
   * off, for the status bar's "Circular References: A1".
   */
  circularReferences(): CellAddress[] {
    return [...this.calc.circular].map(address);
  }

  /** The cells and ranges a formula reads (Trace Precedents), names followed. */
  precedents(sheetId: number, row: number, col: number): Area[] {
    return this.graph.precedents(cellKey(sheetId, row, col));
  }

  /** The formulas reading a cell directly (Trace Dependents). */
  dependents(sheetId: number, row: number, col: number): CellAddress[] {
    const keys = new Set<number>();
    this.graph.forEachReader(sheetId, row, col, (key) => keys.add(key));
    return [...keys].map(address);
  }

  // ---- Editing ----

  /**
   * Puts a constant or formula in a cell, keeping its style. A formula
   * Excel couldn't read is kept as typed and shows #NAME?; check it with
   * `parseFormula` first to point at the problem.
   */
  setCell(sheetId: number, row: number, col: number, input: CellInput): Changes {
    const sheet = this.calc.sheet(sheetId);
    if (!sheet) throw new Error(`No sheet with id ${String(sheetId)}`);
    const old = getCell(sheet, row, col);
    // A spilled value belongs to its formula: deleting it does nothing, as in Excel.
    if (input === null && old?.spillFrom && old.formula === undefined) return this.finish();
    const key = cellKey(sheetId, row, col);
    this.graph.remove(key);
    this.calc.forget(key);
    const cell = { ...(old?.style ? { style: old.style } : {}), value: null as CellValue };
    let enteredFormula = false;
    if (input !== null && typeof input === 'object' && 'formula' in input) {
      const text = input.formula.startsWith('=') ? input.formula.slice(1) : input.formula;
      const parsed = parseFormula(text);
      if (parsed.ok) {
        putCell(sheet, row, col, {
          ...cell,
          formula: printFormula(parsed.ast),
          value: old?.value ?? null,
        });
        this.addFormula(sheetId, row, col);
        enteredFormula = true;
      } else putCell(sheet, row, col, { ...cell, formula: text, value: NAME });
    } else if (isEmptyCell({ ...cell, value: input })) removeCell(sheet, row, col);
    else putCell(sheet, row, col, { ...cell, value: input });
    const value = this.getValue(sheetId, row, col);
    if (value !== (old?.value ?? null)) this.calc.changed.add(key);
    this.calc.markReaders(sheetId, row, col);
    if (enteredFormula && this.workbook.calc.mode === 'manual') this.calc.calculateStale(key);
    return this.finish();
  }

  /** Clears the contents of a range (Delete key), keeping formatting. */
  clearCells(sheetId: number, range: RangeRef): Changes {
    const sheet = this.calc.sheet(sheetId);
    if (!sheet) throw new Error(`No sheet with id ${String(sheetId)}`);
    const cleared: [number, number][] = [];
    forEachCellIn(sheet, range, (cell, row, col) => {
      if (cell.formula !== undefined || (cell.value !== null && !cell.spillFrom))
        cleared.push([row, col]);
    });
    return this.batch(() => {
      for (const [row, col] of cleared) this.setCell(sheetId, row, col, null);
    });
  }

  /** Runs several edits, recalculating once at the end; the changes of them all. */
  batch(edit: () => void): Changes {
    this.batchDepth++;
    try {
      edit();
    } finally {
      this.batchDepth--;
    }
    return this.finish();
  }

  /** Adds or replaces a defined name; formulas using it recalculate. */
  defineName(definition: DefinedName): Changes {
    if (!isValidName(definition.name)) throw new Error(`Invalid name: ${definition.name}`);
    const formula = definition.formula.startsWith('=')
      ? definition.formula.slice(1)
      : definition.formula;
    this.removeName(definition.name, definition.scope);
    this.workbook.names.push({ ...definition, formula });
    this.nameChanged(definition.name);
    return this.finish();
  }

  /** Removes a defined name; formulas using it show #NAME?. */
  deleteName(name: string, scope?: number): Changes {
    this.removeName(name, scope);
    this.nameChanged(name);
    return this.finish();
  }

  /** Changes calculation options; switching to Automatic calculates what waits. */
  setCalcSettings(settings: Partial<CalcSettings>): Changes {
    Object.assign(this.workbook.calc, settings);
    return this.finish();
  }

  // ---- Calculating ----

  /** F9: calculates every formula waiting, and the volatile ones. */
  calculate(): Changes {
    this.recalculate();
    return this.takeChanges();
  }

  /** Shift+F9: calculates the formulas waiting on one sheet, and what they read. */
  calculateSheet(sheetId: number): Changes {
    for (const key of this.graph.volatiles)
      if (keySheet(key) === sheetId) this.calc.markFormula(key);
    this.calc.calculate(sheetId);
    return this.takeChanges();
  }

  /** Ctrl+Alt+F9: calculates every formula in the workbook. */
  calculateFull(): Changes {
    for (const key of this.graph.formulas.keys()) this.calc.dirty.add(key);
    this.calc.calculate();
    return this.takeChanges();
  }

  // ---- Internals ----

  /** Reads every formula in the workbook into the dependency graph, trusting their values. */
  private rebuild(): void {
    this.graph.clear();
    this.calc.sheetsChanged();
    for (const sheet of this.workbook.sheets)
      for (const [row, cols] of sheet.cells)
        for (const [col, cell] of cols)
          if (cell.formula !== undefined) this.addFormula(sheet.id, row, col, false);
  }

  /** Puts the formula stored in a cell into the graph, marking it for calculation unless told not to. */
  private addFormula(sheetId: number, row: number, col: number, mark = true): void {
    const cell = this.calc.sheet(sheetId)?.cells.get(row)?.get(col);
    const parsed = cell?.formula === undefined ? undefined : parseFormula(cell.formula);
    if (!cell || !parsed?.ok) return;
    const key = cellKey(sheetId, row, col);
    const deps = extractDeps(parsed.ast, sheetId, this.calc);
    this.graph.add({ key, sheetId, row, col, ast: parsed.ast, deps });
    if (cell.spill) {
      const bottom = row + cell.spill.rows - 1;
      const right = col + cell.spill.cols - 1;
      this.graph.setSpillTarget(key, { sheetId, top: row, left: col, bottom, right });
    }
    // Where a blocked spill would go isn't saved: work it out again.
    if (mark || cell.value === SPILL) this.calc.markFormula(key);
  }

  private removeName(name: string, scope: number | undefined): void {
    const key = name.toUpperCase();
    this.workbook.names = this.workbook.names.filter(
      (entry) => entry.name.toUpperCase() !== key || entry.scope !== scope,
    );
  }

  /** Re-reads the formulas using a name, whose references may now differ. */
  private nameChanged(name: string): void {
    for (const key of this.graph.readersOfName(name))
      this.addFormula(keySheet(key), keyRow(key), keyCol(key));
  }

  private recalculate(): void {
    for (const key of this.graph.volatiles) this.calc.markFormula(key);
    if (this.workbook.calc.iterate) for (const key of this.calc.loops) this.calc.markFormula(key);
    this.calc.calculate();
  }

  /** Ends an edit: recalculates in Automatic mode (unless inside `batch`) and reports. */
  private finish(): Changes {
    if (this.batchDepth > 0) return { cells: [], circular: [] };
    if (this.workbook.calc.mode === 'auto') this.recalculate();
    return this.takeChanges();
  }

  private takeChanges(): Changes {
    const cells = [...this.calc.changed].map(address);
    const circular = [...this.calc.foundCircular].map(address);
    this.calc.changed.clear();
    this.calc.foundCircular.clear();
    return { cells, circular };
  }
}
