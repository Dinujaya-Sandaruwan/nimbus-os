import { forEachCellIn } from '../model/cells';
import type { Sheet } from '../model/sheet';
import { findName, type DefinedName, type Workbook } from '../model/workbook';

import type { Node } from './ast';
import { ArrayValue, type Area, type Scalar } from './calcValues';
import { cellKey, keyCol, keyRow, keySheet } from './deps';
import { Evaluator, type EvalHost } from './evaluator';
import type { DependencyGraph, FormulaCell } from './graph';
import { parseFormula } from './parser';

/**
 * Thrown by a read of a formula cell that this pass hasn't calculated yet;
 * `Calculator.needs` says which. The scheduler calculates those first and
 * tries again. One instance, so throwing costs no stack capture.
 */
class Pending extends Error {}
const PENDING = new Pending('Cells must be calculated first');

/**
 * Thrown, with iteration off, by a read of a formula still being worked
 * out further up the stack: a circular reference starting at
 * `Calculator.cycleFrom`.
 */
class Circular extends Error {}
const CIRCULAR = new Circular('Circular reference');

export interface CalcOptions {
  /** The clock NOW and TODAY read, in milliseconds since 1970. */
  now?: () => number;
  /** RAND's source, in [0, 1). */
  random?: () => number;
}

/**
 * Calculates formulas in dependency order, and is the evaluator's window
 * on the workbook.
 *
 * Order isn't worked out up front. Formulas to calculate are marked dirty;
 * the scheduler takes each in turn on an explicit stack. Before evaluating
 * one it pushes the dirty cells its references cover, and if evaluation
 * still reads a dirty cell (through a reference only known as it runs) the
 * read throws `PENDING` and the cell goes on the stack too. Each formula is
 * evaluated about once, and a chain of 100,000 cells needs no recursion.
 *
 * Reading a formula that is itself waiting further down the stack means a
 * circular reference. With iteration off, as Excel does, every cell of the
 * loop gets 0 and is reported. With it on, the read takes the cell's last
 * value, and the loop is calculated again until values move less than
 * Maximum Change or Maximum Iterations runs out.
 */
export class Calculator implements EvalHost {
  /** Formulas waiting to be calculated, by cellKey. */
  readonly dirty = new Set<number>();
  /** Cells whose value changed since `takeChanged`. */
  readonly changed = new Set<number>();
  /** Formulas started but not finished: a read of one of these is a circular reference. */
  private readonly inProgress = new Set<number>();
  /** The same formulas, each waiting on the next. */
  private readonly chain: number[] = [];
  private readonly needs: number[] = [];
  /** Where in `chain` the loop just found starts. */
  private cycleFrom = Infinity;
  /** Formulas in a circular reference, as last calculated with iteration off. */
  readonly circular = new Set<number>();
  /** Those found since `takeChanged`. */
  readonly foundCircular = new Set<number>();
  /** Formulas in loops, with iteration on: each calculation iterates them again. */
  readonly loops = new Set<number>();
  private readonly evaluator: Evaluator;
  /** Reads take values as they stand, calculating nothing (manual mode's single cell). */
  private stale = false;
  private passTime = 0;
  private sheetsById = new Map<number, Sheet>();
  private sheetsByName = new Map<string, Sheet>();
  private readonly nameAsts = new WeakMap<DefinedName, { formula: string; ast?: Node }>();
  /** Dirty marking work list. */
  private readonly queue: number[] = [];

  constructor(
    readonly workbook: Workbook,
    readonly graph: DependencyGraph,
    private readonly options: CalcOptions = {},
  ) {
    this.evaluator = new Evaluator(this);
    this.sheetsChanged();
  }

  /** Re-reads the workbook's sheet list after sheets are added, removed or renamed. */
  sheetsChanged(): void {
    this.sheetsById = new Map(this.workbook.sheets.map((sheet) => [sheet.id, sheet]));
    this.sheetsByName = new Map(
      this.workbook.sheets.map((sheet) => [sheet.name.toUpperCase(), sheet]),
    );
  }

  sheet(sheetId: number): Sheet | undefined {
    return this.sheetsById.get(sheetId);
  }

  // ---- Dirty marking ----

  /** Marks a formula and everything depending on it for calculation. */
  markFormula(key: number): void {
    this.mark(key);
    this.propagate();
  }

  /** Marks everything depending on a cell whose value changed. */
  markReaders(sheetId: number, row: number, col: number): void {
    this.graph.forEachReader(sheetId, row, col, this.mark);
    this.propagate();
  }

  private readonly mark = (key: number): void => {
    if (this.dirty.has(key) || !this.graph.formulas.has(key)) return;
    this.dirty.add(key);
    this.queue.push(key);
  };

  private propagate(): void {
    // The queue grows as marked formulas are found; for-of picks up what is appended.
    for (const key of this.queue)
      this.graph.forEachReader(keySheet(key), keyRow(key), keyCol(key), this.mark);
    this.queue.length = 0;
  }

  // ---- Calculation ----

  /** Calculates the dirty formulas, or those on one sheet (and what they read). */
  calculate(sheetId?: number): void {
    this.passTime = this.options.now?.() ?? Date.now();
    const order: number[] = [];
    for (const key of this.dirty)
      if (sheetId === undefined || keySheet(key) === sheetId) order.push(key);
    try {
      this.run(order);
      if (this.loops.size && this.workbook.calc.iterate) this.iterate();
    } finally {
      this.inProgress.clear();
      this.chain.length = 0;
      this.needs.length = 0;
      this.cycleFrom = Infinity;
    }
  }

  /** Stops tracking a formula that is no longer there. */
  forget(key: number): void {
    this.dirty.delete(key);
    this.circular.delete(key);
    this.loops.delete(key);
  }

  private run(order: readonly number[]): void {
    for (const key of order) if (this.dirty.has(key)) this.compute(key);
  }

  /** Calculates the loops found with iteration on again, until they settle. */
  private iterate(): void {
    const { maxIterations, maxChange } = this.workbook.calc;
    for (let pass = 1; pass < maxIterations; pass++) {
      const members = [...this.loops];
      const before = members.map((key) => this.valueAt(key));
      for (const key of members) this.markFormula(key);
      this.run([...this.dirty]);
      let change = 0;
      members.forEach((key, i) => {
        const a = before[i] ?? null;
        const b = this.valueAt(key);
        if (a === b) return;
        change = Math.max(
          change,
          typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) : Infinity,
        );
      });
      if (change < maxChange) return;
    }
  }

  private valueAt(key: number): Scalar {
    return this.sheet(keySheet(key))?.cells.get(keyRow(key))?.get(keyCol(key))?.value ?? null;
  }

  /**
   * Calculates one formula from the values around it as they stand, as
   * Manual mode does for a formula just entered; what it reads stays dirty.
   */
  calculateStale(key: number): void {
    const formula = this.graph.formulas.get(key);
    if (!formula) return;
    this.passTime = this.options.now?.() ?? Date.now();
    this.stale = true;
    try {
      this.store(formula, this.evaluate(formula));
    } finally {
      this.stale = false;
    }
    this.dirty.delete(key);
  }

  private evaluate(formula: FormulaCell): Scalar | ArrayValue {
    return this.evaluator.evaluateFormula(formula.ast, formula.sheetId, formula.row, formula.col);
  }

  private compute(root: number): void {
    const stack = [root];
    while (stack.length) {
      const key = stack[stack.length - 1] ?? root;
      const formula = this.graph.formulas.get(key);
      if (!formula || !this.dirty.has(key)) {
        stack.pop();
        continue;
      }
      if (!this.inProgress.has(key)) {
        this.inProgress.add(key);
        this.chain.push(key);
        this.circular.delete(key);
        this.loops.delete(key);
        if (this.pushDirtyPrecedents(formula, stack)) continue;
      }
      let result: Scalar | ArrayValue;
      try {
        result = this.evaluate(formula);
      } catch (error) {
        if (error === CIRCULAR) {
          this.breakCycle();
          continue;
        }
        if (error !== PENDING) throw error;
        for (const need of this.needs) if (!this.inProgress.has(need)) stack.push(need);
        this.needs.length = 0;
        continue;
      }
      stack.pop();
      this.inProgress.delete(key);
      this.chain.pop();
      this.dirty.delete(key);
      this.store(formula, result);
    }
  }

  /** Gives every formula of the loop just found 0, as Excel does with iteration off. */
  private breakCycle(): void {
    const start = Math.min(this.cycleFrom, this.chain.length - 1);
    this.cycleFrom = Infinity;
    for (const key of this.chain.splice(start)) {
      this.inProgress.delete(key);
      this.dirty.delete(key);
      this.circular.add(key);
      this.foundCircular.add(key);
      const formula = this.graph.formulas.get(key);
      if (formula) this.store(formula, 0);
    }
  }

  /**
   * A read of a formula waiting further down the stack. With iteration on
   * it takes the value as it stands and notes the loop; with it off the
   * loop is broken.
   */
  private readInProgress(key: number): void {
    if (!this.workbook.calc.iterate) {
      this.cycleFrom = Math.min(this.cycleFrom, this.chain.lastIndexOf(key));
      throw CIRCULAR;
    }
    const start = this.chain.lastIndexOf(key);
    for (let i = Math.max(start, 0); i < this.chain.length; i++)
      this.loops.add(this.chain[i] ?? key);
  }

  /** Pushes the dirty formulas a formula's references cover; whether there were any. */
  private pushDirtyPrecedents(formula: FormulaCell, stack: number[]): boolean {
    const before = stack.length;
    const push = (key: number): void => {
      if (this.dirty.has(key) && !this.inProgress.has(key)) stack.push(key);
    };
    for (const key of formula.deps.cells) push(key);
    for (const range of formula.deps.ranges) {
      // Scan whichever is smaller: the dirty set or the range's stored cells.
      if (this.dirty.size <= range.bottom - range.top + 1) {
        for (const key of this.dirty) {
          const row = keyRow(key);
          const col = keyCol(key);
          if (
            keySheet(key) === range.sheetId &&
            row >= range.top &&
            row <= range.bottom &&
            col >= range.left &&
            col <= range.right
          )
            push(key);
        }
        continue;
      }
      const sheet = this.sheet(range.sheetId);
      if (!sheet) continue;
      forEachCellIn(sheet, range, (cell, row, col) => {
        if (cell.formula !== undefined) push(cellKey(range.sheetId, row, col));
      });
    }
    return stack.length > before;
  }

  /** Puts a formula's result in its cell. */
  private store(formula: FormulaCell, result: Scalar | ArrayValue): void {
    const value = result instanceof ArrayValue ? (result.get(0, 0) ?? 0) : result;
    const cell = this.sheet(formula.sheetId)?.cells.get(formula.row)?.get(formula.col);
    if (!cell || cell.value === value) return;
    cell.value = value;
    this.changed.add(formula.key);
  }

  // ---- EvalHost ----

  get date1904(): boolean {
    return this.workbook.date1904;
  }

  sheetId(name: string): number | undefined {
    return this.sheetsByName.get(name.toUpperCase())?.id;
  }

  sheetSpan(first: string, last: string): number[] | undefined {
    const { sheets } = this.workbook;
    const a = sheets.findIndex((sheet) => sheet.name.toUpperCase() === first.toUpperCase());
    const b = sheets.findIndex((sheet) => sheet.name.toUpperCase() === last.toUpperCase());
    if (a < 0 || b < 0) return undefined;
    return sheets.slice(Math.min(a, b), Math.max(a, b) + 1).map((sheet) => sheet.id);
  }

  /**
   * Checks a read of the formula at `key`: if it waits to be calculated,
   * notes it in `needs` and says true; if it is in progress, it is a loop.
   */
  private mustWait(key: number): boolean {
    if (!this.dirty.has(key)) return false;
    if (this.inProgress.has(key)) {
      this.readInProgress(key);
      return false;
    }
    this.needs.push(key);
    return true;
  }

  cellValue(sheetId: number, row: number, col: number): Scalar {
    const cell = this.sheetsById.get(sheetId)?.cells.get(row)?.get(col);
    if (!cell) return null;
    if (cell.formula !== undefined && this.dirty.size > 0 && !this.stale)
      if (this.mustWait(cellKey(sheetId, row, col))) throw PENDING;
    return cell.value;
  }

  forEachValue(
    area: Area,
    visit: (value: Exclude<Scalar, null>, row: number, col: number) => unknown,
  ): void {
    const sheet = this.sheetsById.get(area.sheetId);
    if (!sheet) return;
    const check = this.dirty.size > 0 && !this.stale;
    // Once a pending cell turns up, keep looking for more so they are all
    // calculated in one go; a loop only counts if nothing is pending.
    const state = { pending: false, circular: false };
    forEachCellIn(sheet, area, (cell, row, col) => {
      if (check && cell.formula !== undefined) {
        try {
          if (this.mustWait(cellKey(area.sheetId, row, col))) {
            state.pending = true;
            return true;
          }
        } catch (error) {
          if (error !== CIRCULAR) throw error;
          state.circular = true;
          return true;
        }
      }
      if (state.pending || state.circular || cell.value === null) return true;
      return visit(cell.value, row, col);
    });
    if (state.pending) throw PENDING;
    if (state.circular) throw CIRCULAR;
  }

  spillArea(): Area | undefined {
    return undefined;
  }

  definedName(name: string, sheetId: number): Node | undefined {
    const entry = findName(this.workbook, name, sheetId);
    if (!entry) return undefined;
    let cached = this.nameAsts.get(entry);
    if (cached?.formula !== entry.formula) {
      const parsed = parseFormula(entry.formula);
      cached = parsed.ok ? { formula: entry.formula, ast: parsed.ast } : { formula: entry.formula };
      this.nameAsts.set(entry, cached);
    }
    return cached.ast;
  }

  now(): number {
    return this.passTime;
  }

  random(): number {
    return this.options.random?.() ?? Math.random();
  }
}
