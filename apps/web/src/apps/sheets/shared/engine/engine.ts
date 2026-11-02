import {
  MAX_COLS,
  MAX_ROWS,
  rangeContains,
  rangeSize,
  type CellRef,
  type RangeRef,
} from '../model/address';
import { forEachCellIn, getCell, isEmptyCell, putCell, removeCell } from '../model/cells';
import { isValidSheetName, type Sheet } from '../model/sheet';
import { findTable, tableAt, tableColumnIndex } from '../model/table';
import {
  addSheet as addSheetTo,
  createWorkbook,
  findName,
  isValidName,
  sheetByName,
  type CalcSettings,
  type DefinedName,
  type Workbook,
} from '../model/workbook';
import { cellError, type CellValue } from '../model/values';

import {
  adjustFormulaText,
  type MoveEdit,
  type SheetEdit,
  type ShiftEdit,
  type StructuralEdit,
} from './adjust';
import { mapTree, walk, type Node } from './ast';
import {
  ArrayValue,
  LambdaValue,
  MAX_ARRAY_CELLS,
  RefValue,
  type Area,
  type Value,
} from './calcValues';
import { Calculator, type CalcOptions } from './calc';
import { cellKey, extractDeps, keyCol, keyRow, keySheet } from './deps';
import './functions/index';
import { getFunction } from './functions/registry';
import { DependencyGraph } from './graph';
import { parseFormula } from './parser';
import { adjustSheetParts } from './sheetParts';
import { printFormula } from './printer';
import { clearSpills, moveCells, shiftSheet, wouldPushOff } from './structure';
import { renameInFormula, type TableRename } from './tableRename';
import { translateTree } from './translate';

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

/** What `Engine.evaluate` gives: a value, or rows of values for a range or array. */
export type FormulaResult = CellValue | CellValue[][];

const NAME = cellError('#NAME?');
const SPILL = cellError('#SPILL!');
const VALUE = cellError('#VALUE!');

/** Rows or columns from `start` to `end`, inclusive. */
export interface Span {
  start: number;
  end: number;
}

function spanOf(span: Span | undefined): { span?: Span } {
  return span ? { span: { start: span.start, end: span.end } } : {};
}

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
  /** Parsed formulas no cell holds, for `evaluate`. */
  private readonly looseAsts = new Map<string, Node | null>();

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

  /**
   * Works out a formula no cell holds, as conditional formatting rules and
   * data validation do: `formula` (with or without `=`) is written for
   * cell `base` and read at `at` on sheet `sheetId`, its relative
   * references shifted by the distance between them, as a copied formula's
   * are. Values are taken as they stand, calculating nothing. A formula
   * that can't be read gives #NAME?; a range or array gives its rows of
   * values, empty cells of a range as null.
   */
  evaluate(sheetId: number, formula: string, at: CellRef, base: CellRef = at): FormulaResult {
    const ast = this.looseAst(formula);
    if (!ast) return NAME;
    const value = this.calc.evaluateLoose(
      translateTree(ast, at.row - base.row, at.col - base.col),
      sheetId,
      at.row,
      at.col,
    );
    if (value instanceof RefValue) {
      const area = value.area;
      if (!area) return VALUE;
      const sheet = this.calc.sheet(area.sheetId);
      if (rangeSize(area) > MAX_ARRAY_CELLS) return cellError('#NUM!');
      const rows: CellValue[][] = [];
      for (let row = area.top; row <= area.bottom; row++) {
        const cells = sheet?.cells.get(row);
        const values: CellValue[] = [];
        for (let col = area.left; col <= area.right; col++)
          values.push(cells?.get(col)?.value ?? null);
        rows.push(values);
      }
      return rows.length === 1 && rows[0]?.length === 1 ? (rows[0][0] ?? null) : rows;
    }
    if (value instanceof ArrayValue) {
      if (value instanceof LambdaValue) return cellError('#CALC!');
      if (value.rows === 1 && value.cols === 1) return value.get(0, 0);
      return Array.from({ length: value.rows }, (_, r) =>
        Array.from({ length: value.cols }, (_, c) => value.get(r, c)),
      );
    }
    return value;
  }

  private looseAst(formula: string): Node | null {
    const text = formula.startsWith('=') ? formula.slice(1) : formula;
    let ast = this.looseAsts.get(text);
    if (ast === undefined) {
      const parsed = parseFormula(text);
      ast = parsed.ok ? parsed.ast : null;
      // Rules keep a handful of formulas; a bound keeps one-off ones from piling up.
      if (this.looseAsts.size >= 1000) this.looseAsts.clear();
      this.looseAsts.set(text, ast);
    }
    return ast;
  }

  /**
   * Works out part of a formula as if it stood in a cell, from the values
   * as they stand, changing nothing: what Function Arguments, Evaluate
   * Formula and the Watch Window show. A reference stays a reference.
   */
  evaluateNode(ast: Node, sheetId: number, row: number, col: number): Value {
    return this.calc.evaluateStale(ast, sheetId, row, col);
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

  /**
   * Renames a defined name, and the formulas and names that use it, as
   * Name Manager's Edit does. Formulas meaning another name of the same
   * name, local to their sheet, are left alone.
   */
  renameName(name: string, scope: number | undefined, to: string): Changes {
    if (!isValidName(to)) throw new Error(`Invalid name: ${to}`);
    const key = name.toUpperCase();
    const entry = this.workbook.names.find(
      (each) => each.name.toUpperCase() === key && each.scope === scope,
    );
    if (!entry) throw new Error(`No name ${name}`);
    const taken = this.workbook.names.some(
      (each) =>
        each !== entry && each.name.toUpperCase() === to.toUpperCase() && each.scope === scope,
    );
    if (taken) throw new Error(`A name is already called ${to}`);
    const means = (sheetId: number | undefined) => findName(this.workbook, name, sheetId) === entry;
    const rewrite = (text: string, sheetId: number | undefined) => {
      const parsed = parseFormula(text);
      if (!parsed.ok) return text;
      const renamed = mapTree(parsed.ast, (node) => {
        if (node.type === 'call' && node.name === key && !getFunction(key) && means(sheetId))
          return { ...node, name: to };
        if (node.type !== 'name' || node.name.toUpperCase() !== key) return node;
        const target = node.sheet === undefined ? sheetId : this.calc.sheetId(node.sheet);
        return means(target) ? { ...node, name: to } : node;
      });
      return renamed === parsed.ast ? text : printFormula(renamed);
    };
    for (const sheet of this.workbook.sheets)
      for (const cols of sheet.cells.values())
        for (const cell of cols.values())
          if (cell.formula !== undefined) cell.formula = rewrite(cell.formula, sheet.id);
    for (const each of this.workbook.names) each.formula = rewrite(each.formula, each.scope);
    entry.name = to;
    return this.reload();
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

  // ---- Rows, columns, cells and sheets ----
  //
  // These rewrite every formula and defined name that refers to what moved,
  // then calculate the whole workbook. Their Changes list values that
  // changed in that calculation; redraw the sheets they touched in full.

  /**
   * Inserts `count` rows above row `at`. With `cols`, only the cells in
   * those columns shift down (Insert > Shift cells down). Throws rather
   * than push cells with content off the bottom of the sheet.
   */
  insertRows(sheetId: number, at: number, count = 1, cols?: Span): Changes {
    return this.shift({ type: 'insert', sheetId, axis: 'rows', at, count, ...spanOf(cols) });
  }

  /** Deletes `count` rows from row `at`; with `cols`, only those columns' cells shift up. */
  deleteRows(sheetId: number, at: number, count = 1, cols?: Span): Changes {
    return this.shift({ type: 'delete', sheetId, axis: 'rows', at, count, ...spanOf(cols) });
  }

  /** Inserts `count` columns left of column `at`; with `rows`, only those rows' cells shift right. */
  insertCols(sheetId: number, at: number, count = 1, rows?: Span): Changes {
    return this.shift({ type: 'insert', sheetId, axis: 'cols', at, count, ...spanOf(rows) });
  }

  /** Deletes `count` columns from column `at`; with `rows`, only those rows' cells shift left. */
  deleteCols(sheetId: number, at: number, count = 1, rows?: Span): Changes {
    return this.shift({ type: 'delete', sheetId, axis: 'cols', at, count, ...spanOf(rows) });
  }

  /**
   * Cuts `from` and pastes it with its top-left at `toRow`, `toCol` on sheet
   * `toSheetId`, replacing what was there. Formulas pointing into `from`
   * follow it; those pointing only at cells pasted over get #REF!.
   */
  moveRange(sheetId: number, from: RangeRef, toSheetId: number, toRow: number, toCol: number) {
    const source = this.sheetOrThrow(sheetId);
    const target = this.sheetOrThrow(toSheetId);
    const bottom = toRow + from.bottom - from.top;
    const right = toCol + from.right - from.left;
    if (toRow < 0 || toCol < 0 || bottom >= MAX_ROWS || right >= MAX_COLS)
      throw new Error('The cells would land off the sheet');
    const edit: MoveEdit = {
      type: 'move',
      sheetId,
      sheetName: source.name,
      from: { top: from.top, left: from.left, bottom: from.bottom, right: from.right },
      toSheetId,
      toSheetName: target.name,
      toRow,
      toCol,
    };
    return this.restructure(edit, () => {
      moveCells(source, edit.from, target, toRow, toCol);
    });
  }

  /** Adds a sheet at `index` (the end by default); references to its name now find it. */
  addSheet(name?: string, index?: number): Changes & { sheetId: number } {
    const sheet = addSheetTo(this.workbook, name, index);
    return { ...this.reload(), sheetId: sheet.id };
  }

  /** Renames a sheet, and every reference to it. */
  renameSheet(sheetId: number, name: string): Changes {
    const sheet = this.sheetOrThrow(sheetId);
    if (!isValidSheetName(name)) throw new Error(`Invalid sheet name: ${name}`);
    const taken = sheetByName(this.workbook, name);
    if (taken && taken !== sheet) throw new Error(`A sheet is already called ${name}`);
    const edit: SheetEdit = { type: 'sheet', from: sheet.name, to: name, order: this.sheetNames() };
    return this.restructure(edit, () => {
      sheet.name = name;
    });
  }

  /**
   * Deletes a sheet with its local names. References to it become #REF!;
   * 3D references ending on it end on the sheet next to it instead.
   */
  deleteSheet(sheetId: number): Changes {
    this.sheetOrThrow(sheetId);
    if (this.workbook.sheets.length === 1) throw new Error('A workbook needs a sheet');
    const name = this.sheetOrThrow(sheetId).name;
    this.workbook.names = this.workbook.names.filter((entry) => entry.scope !== sheetId);
    const edit: SheetEdit = { type: 'sheet', from: name, to: undefined, order: this.sheetNames() };
    return this.restructure(edit, () => {
      this.workbook.sheets = this.workbook.sheets.filter((sheet) => sheet.id !== sheetId);
    });
  }

  /** Moves a sheet's tab to `index`, which changes what 3D references span. */
  moveSheet(sheetId: number, index: number): Changes {
    const sheet = this.sheetOrThrow(sheetId);
    const sheets = this.workbook.sheets.filter((entry) => entry !== sheet);
    sheets.splice(Math.max(0, Math.min(index, sheets.length)), 0, sheet);
    this.workbook.sheets = sheets;
    return this.reload();
  }

  /**
   * Says rows were hidden or shown (by hand, or a filter through the
   * sheet's `filteredRows`): SUBTOTAL and AGGREGATE, which skip hidden
   * rows, calculate again.
   */
  rowsHidden(): Changes {
    for (const [key, formula] of this.graph.formulas) {
      const calls: string[] = [];
      walk(formula.ast, (node) => {
        if (node.type === 'call') calls.push(node.name);
      });
      if (calls.some((name) => /^(?:_xlfn\.)?(?:SUBTOTAL|AGGREGATE)$/i.test(name)))
        this.calc.markFormula(key);
    }
    return this.finish();
  }

  // ---- Tables ----

  /**
   * Says sheets' tables were added, removed, resized or restyled, or their
   * header or total rows turned on or off: structured references find
   * their cells afresh and everything calculates again. Rename with
   * renameTable and renameTableColumn, which rewrite formulas too.
   */
  tablesChanged(): Changes {
    return this.reload();
  }

  /** Renames a table and every structured reference and formula naming it. */
  renameTable(name: string, to: string): Changes {
    const found = findTable(this.workbook.sheets, name);
    if (!found) throw new Error(`No table called ${name}`);
    if (!isValidName(to)) throw new Error(`Invalid table name: ${to}`);
    const taken = findTable(this.workbook.sheets, to);
    const key = to.toUpperCase();
    if (
      (taken && taken.table !== found.table) ||
      this.workbook.names.some((entry) => entry.name.toUpperCase() === key)
    )
      throw new Error(`The name ${to} is taken`);
    this.renameInTables({ table: found.table.name, name: to });
    found.table.name = to;
    return this.reload();
  }

  /** Renames a table's column and the structured references to it. */
  renameTableColumn(tableName: string, from: string, to: string): Changes {
    const found = findTable(this.workbook.sheets, tableName);
    const index = found ? tableColumnIndex(found.table, from) : -1;
    const column = found?.table.columns[index];
    if (!found || !column) throw new Error(`No column ${from} in ${tableName}`);
    const other = tableColumnIndex(found.table, to);
    if (other >= 0 && other !== index) throw new Error(`${tableName} already has a column ${to}`);
    this.renameInTables({ table: found.table.name, column: { from: column.name, to } });
    column.name = to;
    return this.reload();
  }

  // ---- Internals ----

  /** Rewrites the formulas of cells, names and table columns for a renamed table or column. */
  private renameInTables(rename: TableRename): void {
    for (const sheet of this.workbook.sheets) {
      for (const [row, cols] of sheet.cells)
        for (const [col, cell] of cols) {
          if (cell.formula === undefined) continue;
          const own = tableAt(sheet.tables, row, col)?.name;
          cell.formula = renameInFormula(cell.formula, own, rename);
        }
      for (const table of sheet.tables ?? [])
        for (const column of table.columns) {
          if (column.formula !== undefined)
            column.formula = renameInFormula(column.formula, table.name, rename);
          if (column.totalsFormula !== undefined)
            column.totalsFormula = renameInFormula(column.totalsFormula, table.name, rename);
        }
    }
    for (const entry of this.workbook.names)
      entry.formula = renameInFormula(entry.formula, undefined, rename);
  }

  private sheetOrThrow(sheetId: number): Sheet {
    const sheet = this.calc.sheet(sheetId);
    if (!sheet) throw new Error(`No sheet with id ${String(sheetId)}`);
    return sheet;
  }

  private sheetNames(): string[] {
    return this.workbook.sheets.map((sheet) => sheet.name);
  }

  private shift(edit: ShiftEdit): Changes {
    const sheet = this.sheetOrThrow(edit.sheetId);
    const max = edit.axis === 'rows' ? MAX_ROWS : MAX_COLS;
    if (edit.count < 1 || edit.at < 0 || edit.at + edit.count > max)
      throw new Error('No such rows or columns');
    if (wouldPushOff(sheet, edit))
      throw new Error('Cells with content would be pushed off the sheet');
    return this.restructure(edit, () => {
      shiftSheet(sheet, edit);
    });
  }

  /**
   * Applies a structural edit: rewrites formulas and names for it while the
   * cells are where they were, makes the change, then calculates afresh.
   * Spills are emptied first and spill again where their formulas end up.
   */
  private restructure(edit: StructuralEdit, change: () => void): Changes {
    for (const sheet of this.workbook.sheets) clearSpills(sheet);
    const sheetIdOf = (name: string) => this.calc.sheetId(name);
    const moved = edit.type === 'move' ? edit : undefined;
    for (const sheet of this.workbook.sheets)
      for (const [row, cols] of sheet.cells)
        for (const [col, cell] of cols) {
          if (cell.formula === undefined) continue;
          const moving = moved?.sheetId === sheet.id && rangeContains(moved.from, row, col);
          cell.formula = adjustFormulaText(
            cell.formula,
            { sheetId: sheet.id, sheetIdOf, moving },
            edit,
          );
        }
    for (const entry of this.workbook.names)
      entry.formula = adjustFormulaText(entry.formula, { sheetId: entry.scope, sheetIdOf }, edit);
    adjustSheetParts(this.workbook, edit, sheetIdOf);
    change();
    return this.reload();
  }

  /** Re-reads every sheet and formula after the workbook's shape changed, and calculates it all. */
  private reload(): Changes {
    this.calc.reset();
    this.rebuild();
    for (const key of this.graph.formulas.keys()) this.calc.dirty.add(key);
    return this.finish();
  }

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
    const deps = extractDeps(parsed.ast, sheetId, this.calc, { row, col });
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
