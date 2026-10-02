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
 */
export class Calculator implements EvalHost {
  /** Formulas waiting to be calculated, by cellKey. */
  readonly dirty = new Set<number>();
  /** Cells whose value changed since `takeChanged`. */
  readonly changed = new Set<number>();
  /** Formulas started but not finished: a read of one of these is a circular reference. */
  private readonly inProgress = new Set<number>();
  private readonly needs: number[] = [];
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
      for (const key of order) if (this.dirty.has(key)) this.compute(key);
    } finally {
      this.inProgress.clear();
      this.needs.length = 0;
    }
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
        if (this.pushDirtyPrecedents(formula, stack)) continue;
      }
      let result: Scalar | ArrayValue;
      try {
        result = this.evaluate(formula);
      } catch (error) {
        if (error !== PENDING) throw error;
        for (const need of this.needs) if (!this.inProgress.has(need)) stack.push(need);
        this.needs.length = 0;
        continue;
      }
      stack.pop();
      this.inProgress.delete(key);
      this.dirty.delete(key);
      this.store(formula, result);
    }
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

  /** Whether reading the formula at `key` must wait for it to be calculated. */
  private isPending(key: number): boolean {
    return this.dirty.has(key) && !this.inProgress.has(key);
  }

  cellValue(sheetId: number, row: number, col: number): Scalar {
    const cell = this.sheetsById.get(sheetId)?.cells.get(row)?.get(col);
    if (!cell) return null;
    if (cell.formula !== undefined && this.dirty.size > 0 && !this.stale) {
      const key = cellKey(sheetId, row, col);
      if (this.isPending(key)) {
        this.needs.push(key);
        throw PENDING;
      }
    }
    return cell.value;
  }

  forEachValue(
    area: Area,
    visit: (value: Exclude<Scalar, null>, row: number, col: number) => unknown,
  ): void {
    const sheet = this.sheetsById.get(area.sheetId);
    if (!sheet) return;
    const check = this.dirty.size > 0 && !this.stale;
    // Once a pending cell turns up, keep looking for more so they are all calculated in one go.
    const state = { pending: false };
    forEachCellIn(sheet, area, (cell, row, col) => {
      if (check && cell.formula !== undefined) {
        const key = cellKey(area.sheetId, row, col);
        if (this.isPending(key)) {
          this.needs.push(key);
          state.pending = true;
          return true;
        }
      }
      if (state.pending || cell.value === null) return true;
      return visit(cell.value, row, col);
    });
    if (state.pending) throw PENDING;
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
