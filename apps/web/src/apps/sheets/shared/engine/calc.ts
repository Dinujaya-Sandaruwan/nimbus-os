import { MAX_COLS, MAX_ROWS, rangesOverlap } from '../model/address';
import {
  forEachCellIn,
  hasContent,
  isEmptyCell,
  putCell,
  removeCell,
  type Cell,
} from '../model/cells';
import { columnWidth, pxToChars, type Sheet } from '../model/sheet';
import { getStyle } from '../model/styles';
import { cellError, type CellError } from '../model/values';
import { findName, type DefinedName, type Workbook } from '../model/workbook';

import type { Node } from './ast';
import { ArrayValue, type Area, type Scalar, type Value } from './calcValues';
import { cellKey, keyCol, keyRow, keySheet } from './deps';
import { Evaluator, type EvalHost } from './evaluator';
import type { CellLook, PivotDataRequest, RowHidden } from './functions/registry';
import type { DependencyGraph, FormulaCell } from './graph';
import { parseFormula } from './parser';
import { pickTable, tableInfo, type TableInfo } from './structured';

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

const SPILL = cellError('#SPILL!');

/**
 * How often one pass may calculate a formula again because a spill moved
 * under it: enough for spills feeding spills, without looping forever when
 * two arrays keep blocking each other.
 */
const MAX_REMARKS = 8;

export interface CalcOptions {
  /** The clock NOW and TODAY read, in milliseconds since 1970. */
  now?: () => number;
  /** RAND's source, in [0, 1). */
  random?: () => number;
  /** GETPIVOTDATA's source: the PivotTable value a request names in the engine's workbook, undefined for #REF!. */
  pivotData?: (request: PivotDataRequest, workbook: Workbook) => Scalar | undefined;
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
  private tables: TableInfo[] = [];
  private readonly nameAsts = new WeakMap<DefinedName, { formula: string; ast?: Node }>();
  /** Dirty marking work list. */
  private readonly queue: number[] = [];
  /** The order the running pass works through; formulas marked mid-pass join it. */
  private passOrder: number[] | undefined;
  /** How often each formula was marked again in this pass. */
  private readonly remarks = new Map<number, number>();

  constructor(
    readonly workbook: Workbook,
    readonly graph: DependencyGraph,
    private readonly options: CalcOptions = {},
  ) {
    this.evaluator = new Evaluator(this);
    this.sheetsChanged();
  }

  /** Re-reads the workbook's sheet list (and tables) after sheets are added, removed or renamed. */
  sheetsChanged(): void {
    this.sheetsById = new Map(this.workbook.sheets.map((sheet) => [sheet.id, sheet]));
    this.sheetsByName = new Map(
      this.workbook.sheets.map((sheet) => [sheet.name.toUpperCase(), sheet]),
    );
    this.tables = this.workbook.sheets.flatMap((sheet) =>
      (sheet.tables ?? []).map((table) => tableInfo(sheet.id, table)),
    );
  }

  /** Forgets every formula's state, for a workbook whose cells all moved; re-reads the sheets. */
  reset(): void {
    this.dirty.clear();
    this.circular.clear();
    this.loops.clear();
    this.sheetsChanged();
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

  /**
   * Marks everything depending on a cell whose value changed, and array
   * formulas whose result would cover it (typing there blocks them,
   * clearing it may free them).
   */
  markReaders(sheetId: number, row: number, col: number): void {
    this.graph.forEachReader(sheetId, row, col, this.mark);
    this.graph.forEachSpillOver(sheetId, row, col, this.mark);
    this.propagate();
  }

  private readonly mark = (key: number): void => {
    if (this.dirty.has(key) || !this.graph.formulas.has(key)) return;
    if (this.passOrder) {
      // Marked mid-pass by a spill that moved: calculate it (again) in this pass, a few times at most.
      const count = this.remarks.get(key) ?? 0;
      if (count >= MAX_REMARKS) return;
      this.remarks.set(key, count + 1);
      this.passOrder.push(key);
    }
    this.dirty.add(key);
    this.queue.push(key);
  };

  private propagate(): void {
    // The queue grows as marked formulas are found; for-of picks up what is appended.
    for (const key of this.queue) {
      const sheetId = keySheet(key);
      this.graph.forEachReader(sheetId, keyRow(key), keyCol(key), this.mark);
      // Whatever reads the cells its array spilled into depends on it too.
      const spill = this.graph.spillTarget(key);
      if (!spill) continue;
      const cells = this.sheet(sheetId)?.cells;
      for (let row = spill.top; row <= spill.bottom; row++)
        for (let col = spill.left; col <= spill.right; col++)
          if (cells?.get(row)?.get(col)?.spillFrom)
            this.graph.forEachReader(sheetId, row, col, this.mark);
    }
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

  /** Stops tracking a formula that is no longer there, emptying the cells it spilled into. */
  forget(key: number): void {
    this.dirty.delete(key);
    this.circular.delete(key);
    this.loops.delete(key);
    const sheet = this.sheet(keySheet(key));
    const cell = sheet?.cells.get(keyRow(key))?.get(keyCol(key));
    if (sheet && cell) this.clearSpill(sheet, key, cell);
  }

  private run(order: number[]): void {
    this.passOrder = order;
    this.remarks.clear();
    try {
      // Formulas marked mid-pass are appended to `order`; for-of reaches them.
      for (const key of order) if (this.dirty.has(key)) this.compute(key);
    } finally {
      this.passOrder = undefined;
    }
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

  /**
   * Works out a formula no cell holds, as if it sat at `row`, `col`, from
   * the values as they stand; references come back as references.
   */
  evaluateLoose(ast: Node, sheetId: number, row: number, col: number): Value {
    const stale = this.stale;
    if (!this.passOrder) this.passTime = this.options.now?.() ?? Date.now();
    this.stale = true;
    try {
      return this.evaluator.evaluateTop(ast, sheetId, row, col);
    } finally {
      this.stale = stale;
    }
  }

  /**
   * Works out `ast` as if it stood in the cell at `row`, `col`, from the
   * values as they stand, changing nothing; a reference stays one.
   */
  evaluateStale(ast: Node, sheetId: number, row: number, col: number): Value {
    this.passTime = this.options.now?.() ?? Date.now();
    this.stale = true;
    try {
      return this.evaluator.eval(ast, { sheetId, row, col, names: undefined });
    } finally {
      this.stale = false;
    }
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

  /** Puts a formula's result in its cell, spilling an array into the cells beside it. */
  private store(formula: FormulaCell, result: Scalar | ArrayValue): void {
    const sheet = this.sheet(formula.sheetId);
    const cell = sheet?.cells.get(formula.row)?.get(formula.col);
    if (!sheet || !cell) return;
    let value: Scalar;
    if (result instanceof ArrayValue) value = this.spill(sheet, formula, cell, result);
    else {
      this.graph.setSpillTarget(formula.key, undefined);
      this.clearSpill(sheet, formula.key, cell);
      value = result;
    }
    if (cell.value === value) return;
    cell.value = value;
    this.changed.add(formula.key);
  }

  /**
   * Writes an array result over the cells it covers, as Excel's dynamic
   * arrays do, and gives the value for the formula's own cell: the array's
   * first, or #SPILL! when something is in the way (a value, a formula,
   * another spill or a merge) or the array runs off the sheet.
   */
  private spill(sheet: Sheet, formula: FormulaCell, cell: Cell, array: ArrayValue): Scalar {
    const { key, sheetId, row, col } = formula;
    const bottom = row + array.rows - 1;
    const right = col + array.cols - 1;
    if (bottom >= MAX_ROWS || right >= MAX_COLS) {
      this.graph.setSpillTarget(key, undefined);
      this.clearSpill(sheet, key, cell);
      return SPILL;
    }
    const area: Area = { sheetId, top: row, left: col, bottom, right };
    // Kept while blocked too, so clearing what is in the way spills it again.
    this.graph.setSpillTarget(key, area);
    if (this.blocked(sheet, formula, area)) {
      this.clearSpill(sheet, key, cell);
      return SPILL;
    }
    const old = cell.spill;
    if (old)
      for (let r = row; r < row + old.rows; r++)
        for (let c = col; c < col + old.cols; c++)
          if (r > bottom || c > right) this.clearSpilled(sheet, key, r, c);
    cell.spill = { rows: array.rows, cols: array.cols };
    for (let r = row; r <= bottom; r++)
      for (let c = col; c <= right; c++) {
        if (r === row && c === col) continue;
        const value = array.get(r - row, c - col) ?? 0;
        const target = sheet.cells.get(r)?.get(c);
        if (target?.spillFrom && target.value === value) continue;
        if (target) {
          target.value = value;
          target.spillFrom = { row, col };
        } else putCell(sheet, r, c, { value, spillFrom: { row, col } });
        this.changed.add(cellKey(sheetId, r, c));
        this.graph.forEachReader(sheetId, r, c, this.mark);
      }
    this.propagate();
    return array.get(0, 0) ?? 0;
  }

  /** Whether something other than this formula's own spill is in the way of `area`. */
  private blocked(sheet: Sheet, formula: FormulaCell, area: Area): boolean {
    if (sheet.merges.some((merge) => rangesOverlap(merge, area))) return true;
    const state = { blocked: false };
    forEachCellIn(sheet, area, (cell, row, col) => {
      if (row === formula.row && col === formula.col) return true;
      const own = cell.spillFrom?.row === formula.row && cell.spillFrom.col === formula.col;
      if (own || !hasContent(cell)) return true;
      state.blocked = true;
      return false;
    });
    return state.blocked;
  }

  /** Empties the cells an array formula spilled into. */
  private clearSpill(sheet: Sheet, key: number, cell: Cell): void {
    const old = cell.spill;
    if (!old) return;
    delete cell.spill;
    const row = keyRow(key);
    const col = keyCol(key);
    for (let r = row; r < row + old.rows; r++)
      for (let c = col; c < col + old.cols; c++)
        if (r !== row || c !== col) this.clearSpilled(sheet, key, r, c);
    this.propagate();
  }

  /** Empties one cell spilled from the formula at `key`, if it still is. */
  private clearSpilled(sheet: Sheet, key: number, row: number, col: number): void {
    const target = sheet.cells.get(row)?.get(col);
    if (target?.spillFrom?.row !== keyRow(key) || target.spillFrom.col !== keyCol(key)) return;
    delete target.spillFrom;
    target.value = null;
    if (isEmptyCell(target)) removeCell(sheet, row, col);
    this.changed.add(cellKey(sheet.id, row, col));
    this.graph.forEachReader(sheet.id, row, col, this.mark);
    // An array formula this one was in the way of may spill now.
    this.graph.forEachSpillOver(sheet.id, row, col, (anchor) => {
      if (anchor !== key) this.mark(anchor);
    });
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
    if (this.dirty.size > 0 && !this.stale) {
      const source = sourceKey(cell, sheetId, row, col);
      if (source !== undefined && this.mustWait(source)) throw PENDING;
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
    // Once a pending cell turns up, keep looking for more so they are all
    // calculated in one go; a loop only counts if nothing is pending.
    const state = { pending: false, circular: false };
    forEachCellIn(sheet, area, (cell, row, col) => {
      const source = check ? sourceKey(cell, area.sheetId, row, col) : undefined;
      if (source !== undefined) {
        try {
          if (this.mustWait(source)) {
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

  cellFormula(sheetId: number, row: number, col: number): Node | undefined {
    return this.graph.formulas.get(cellKey(sheetId, row, col))?.ast;
  }

  pivotData(request: PivotDataRequest): Scalar | undefined {
    return this.options.pivotData?.(request, this.workbook);
  }

  /** Hidden rows, telling those a filter hid from those hidden by hand. */
  rowHidden(sheetId: number, row: number): RowHidden {
    const sheet = this.sheetsById.get(sheetId);
    if (!sheet?.hiddenRows.has(row)) return undefined;
    return sheet.filteredRows?.has(row) ? 'filtered' : 'hidden';
  }

  /** The cells an array formula spilled into, for `A1#`; #SPILL! while it is blocked. */
  spillArea(sheetId: number, row: number, col: number): Area | CellError | undefined {
    const cell = this.sheetsById.get(sheetId)?.cells.get(row)?.get(col);
    if (cell?.formula === undefined) return undefined;
    if (this.dirty.size > 0 && !this.stale && this.mustWait(cellKey(sheetId, row, col)))
      throw PENDING;
    if (cell.spill)
      return {
        sheetId,
        top: row,
        left: col,
        bottom: row + cell.spill.rows - 1,
        right: col + cell.spill.cols - 1,
      };
    return cell.value === SPILL ? SPILL : undefined;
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

  table(name: string | undefined, sheetId: number, row: number, col: number) {
    return pickTable(this.tables, name, sheetId, row, col);
  }

  formula(sheetId: number, row: number, col: number): string | undefined {
    return this.sheetsById.get(sheetId)?.cells.get(row)?.get(col)?.formula;
  }

  sheetIds(): readonly number[] {
    return this.workbook.sheets.map((sheet) => sheet.id);
  }

  sheetName(sheetId: number): string | undefined {
    return this.sheetsById.get(sheetId)?.name;
  }

  cellLook(sheetId: number, row: number, col: number): CellLook | undefined {
    const sheet = this.sheetsById.get(sheetId);
    if (!sheet) return undefined;
    const id =
      sheet.cells.get(row)?.get(col)?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
    const { numFmt, hAlign, locked } = getStyle(this.workbook.styles, id);
    return {
      numFmt,
      hAlign,
      locked,
      width: pxToChars(columnWidth(sheet, col)),
      defaultWidth: !sheet.colWidths.has(col),
    };
  }

  now(): number {
    return this.passTime;
  }

  random(): number {
    return this.options.random?.() ?? Math.random();
  }
}

/**
 * The formula a cell's value comes from, by cellKey: its own, or the one
 * that spilled into it. Undefined for a constant.
 */
function sourceKey(cell: Cell, sheetId: number, row: number, col: number): number | undefined {
  if (cell.formula !== undefined) return cellKey(sheetId, row, col);
  if (cell.spillFrom) return cellKey(sheetId, cell.spillFrom.row, cell.spillFrom.col);
  return undefined;
}
