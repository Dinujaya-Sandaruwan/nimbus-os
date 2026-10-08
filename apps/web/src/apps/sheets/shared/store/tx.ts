import { type Changes, type CellInput, type Engine } from '../engine/engine';
import { parseInput } from '../format/parseInput';
import { MAX_COLS, type RangeRef } from '../model/address';
import { forEachCellIn, getCell } from '../model/cells';
import { type Sheet } from '../model/sheet';
import { setStyleIdAt, styleIdAt } from '../model/styleAt';
import { getStyle, patchStyle, type CellStyle } from '../model/styles';
import { sheetById, type DefinedName, type Workbook } from '../model/workbook';

import { type Revisions } from './revisions';
import { isWholeColumns, isWholeRows } from './selection';

/** A style change: fields to set, or a function of each cell's style giving them. */
export type StylePatch = Partial<CellStyle> | ((style: Readonly<CellStyle>) => Partial<CellStyle>);

/** Sheet settings a transaction may change directly. */
export type SheetPatch = Partial<
  Pick<
    Sheet,
    | 'tabColor'
    | 'visibility'
    | 'freeze'
    | 'showGridlines'
    | 'defaultColWidth'
    | 'defaultRowHeight'
    | 'pageBreaks'
    | 'pageSetup'
    | 'conditionalFormats'
    | 'sortState'
    | 'autoFilter'
    | 'tables'
    | 'filteredRows'
    | 'validations'
    | 'outline'
    | 'dataTables'
    | 'scenarios'
    | 'hyperlinks'
    | 'notes'
    | 'comments'
  >
>;

/** One recorded change: how to take it back and how to make it again. */
export interface Step {
  undo: () => void;
  redo: () => void;
}

/**
 * What a transaction edits a workbook through. Every change to a workbook
 * goes through one of these, inside `store.transact`, so that the grid
 * redraws what changed and Undo can take it back.
 *
 * Changes to cells' contents recalculate once, when the transaction ends;
 * values read inside it may be stale. A change the Tx has no method for
 * can still be undone: make it, then `record` how to take it back.
 */
export interface Tx {
  /** The engine edits go to; read from it freely, but change cells only through the Tx. */
  readonly engine: Engine;
  readonly workbook: Workbook;
  /** Puts a constant or formula in a cell, keeping its style. */
  setCell(sheetId: number, row: number, col: number, input: CellInput): void;
  /**
   * Puts text in a cell as if typed: `=` starts a formula, `12%` is a
   * number formatted as a percentage, and so on (parseInput), taking the
   * cell's format into account and setting the one typed.
   */
  enter(sheetId: number, row: number, col: number, text: string): void;
  /** Clears the contents of ranges, keeping their formatting (Delete). */
  clearContents(sheetId: number, ranges: readonly RangeRef[]): void;
  /** Gives one cell a style id from the workbook's style table. */
  setStyleId(sheetId: number, row: number, col: number, id: number): void;
  /** Gives a whole column a style id, or none with null; its cells' own styles stay. */
  setColStyle(sheetId: number, col: number, id: number | null): void;
  setRowStyle(sheetId: number, row: number, id: number | null): void;
  /**
   * Changes the style of every cell in ranges. Whole rows and columns
   * keep the change as their own style too, so cells filled in later
   * pick it up, as in Excel.
   */
  patchStyle(sheetId: number, ranges: readonly RangeRef[], patch: StylePatch): void;
  /** Sets a column's width in pixels at 100%, or back to the default with null. */
  setColWidth(sheetId: number, col: number, width: number | null): void;
  /** Sets a row's height in pixels at 100%, or back to the default with null. */
  setRowHeight(sheetId: number, row: number, height: number | null): void;
  setHidden(
    sheetId: number,
    axis: 'rows' | 'cols',
    indices: Iterable<number>,
    hidden: boolean,
  ): void;
  /** Replaces the sheet's merged areas. */
  setMerges(sheetId: number, merges: RangeRef[]): void;
  updateSheet(sheetId: number, patch: SheetPatch): void;
  /** Adds a defined name, or replaces the one of that name in its scope (Define Name). */
  defineName(definition: DefinedName): void;
  /** Removes a defined name from a sheet's scope, or the workbook's when `scope` is undefined. */
  deleteName(name: string, scope?: number): void;
  /**
   * Runs a change that reshapes the workbook through the engine, such as
   * inserting rows or deleting a sheet; everything is redrawn after, and
   * undoing it puts back a copy of the workbook from before.
   */
  structure<T>(change: (engine: Engine) => T): T;
  /** Says rows of a sheet need drawing again, for changes made some other way; all of them without `rows`. */
  touch(sheetId: number, rows?: Iterable<number>): void;
  /** Adds a step to undo, for a change made without the Tx's other methods. */
  record(step: Step): void;
}

/** The pieces a transaction works with, handed over by the store. */
export interface TxContext {
  engine: () => Engine;
  revisions: Revisions;
}

export function sheetOf(workbook: Workbook, sheetId: number): Sheet {
  const sheet = sheetById(workbook, sheetId);
  if (!sheet) throw new Error(`No sheet with id ${String(sheetId)}`);
  return sheet;
}

/** Rows of each sheet that changed value, to redraw. */
export function touchChanges(revisions: Revisions, changes: Changes): void {
  const bySheet = new Map<number, number[]>();
  for (const { sheetId, row } of changes.cells) {
    let rows = bySheet.get(sheetId);
    if (!rows) bySheet.set(sheetId, (rows = []));
    rows.push(row);
  }
  for (const [sheetId, rows] of bySheet) revisions.touchRows(sheetId, rows);
}

/** Says a range's rows need drawing again; the whole sheet when that's cheaper. */
export function touchRange(revisions: Revisions, sheetId: number, range: RangeRef): void {
  if (range.bottom - range.top > 5000) revisions.touchSheet(sheetId);
  else {
    const rows: number[] = [];
    for (let row = range.top; row <= range.bottom; row++) rows.push(row);
    revisions.touchRows(sheetId, rows);
  }
}

/** Tx.enter, in terms of a Tx's simpler methods so a recording Tx records them. */
export function enterText(tx: Tx, sheetId: number, row: number, col: number, text: string): void {
  const book = tx.workbook;
  const sheet = sheetOf(book, sheetId);
  const style = getStyle(book.styles, styleIdAt(sheet, row, col));
  const parsed = parseInput(text, {
    format: style.numFmt,
    dateSystem: book.date1904 ? 1904 : 1900,
  });
  if ('formula' in parsed) {
    tx.setCell(sheetId, row, col, { formula: parsed.formula });
    return;
  }
  tx.setCell(sheetId, row, col, parsed.value);
  if (parsed.format !== undefined)
    tx.setStyleId(
      sheetId,
      row,
      col,
      patchStyle(book.styles, styleIdAt(sheet, row, col), { numFmt: parsed.format }),
    );
}

/** Tx.patchStyle, in terms of a Tx's simpler methods. */
export function patchStyles(
  tx: Tx,
  sheetId: number,
  ranges: readonly RangeRef[],
  patch: StylePatch,
): void {
  const book = tx.workbook;
  const sheet = sheetOf(book, sheetId);
  const patched = new Map<number, number>();
  const next = (id: number) => {
    let result = patched.get(id);
    if (result === undefined) {
      const style = getStyle(book.styles, id);
      result = patchStyle(book.styles, id, typeof patch === 'function' ? patch(style) : patch);
      patched.set(id, result);
    }
    return result;
  };
  for (const range of ranges) {
    const cols = isWholeColumns(range);
    const rows = isWholeRows(range);
    // Cells with a style of their own take the change too; collected first, as changing them moves them.
    const own: [number, number, number][] = [];
    if (cols || rows)
      forEachCellIn(sheet, range, (cell, row, col) => {
        if (cell.style !== undefined) own.push([row, col, cell.style]);
      });
    if (cols && rows) {
      // The whole sheet: every column takes it, and rows with a style of their own, never
      // a style for each of the million rows.
      for (const [row, id] of sheet.rowStyles) tx.setRowStyle(sheetId, row, next(id));
      for (let col = 0; col < MAX_COLS; col++)
        tx.setColStyle(sheetId, col, next(sheet.colStyles.get(col) ?? 0));
      for (const [row, col, id] of own) tx.setStyleId(sheetId, row, col, next(id));
      continue;
    }
    if (cols && !rows) {
      // Rows with a style of their own would cover the column's: their empty cells get it.
      for (const [row, id] of sheet.rowStyles)
        for (let col = range.left; col <= range.right; col++)
          if (!getCell(sheet, row, col)) tx.setStyleId(sheetId, row, col, next(id));
      for (let col = range.left; col <= range.right; col++)
        tx.setColStyle(sheetId, col, next(sheet.colStyles.get(col) ?? 0));
    }
    if (rows)
      for (let row = range.top; row <= range.bottom; row++)
        tx.setRowStyle(sheetId, row, next(sheet.rowStyles.get(row) ?? 0));
    if (cols || rows) {
      for (const [row, col, id] of own) tx.setStyleId(sheetId, row, col, next(id));
      continue;
    }
    for (let row = range.top; row <= range.bottom; row++)
      for (let col = range.left; col <= range.right; col++)
        tx.setStyleId(sheetId, row, col, next(styleIdAt(sheet, row, col)));
  }
}

/**
 * Builds a Tx that makes changes without recording them, which undo and
 * redo replay through.
 */
export function createTx(context: TxContext): Tx {
  const { revisions } = context;
  const engine = () => context.engine();
  const workbook = () => engine().workbook;
  const sheet = (sheetId: number) => sheetOf(workbook(), sheetId);

  const tx: Tx = {
    get engine() {
      return engine();
    },
    get workbook() {
      return workbook();
    },
    setCell(sheetId, row, col, input) {
      touchChanges(revisions, engine().setCell(sheetId, row, col, input));
      revisions.touchRows(sheetId, [row]);
    },
    enter: (sheetId, row, col, text) => enterText(tx, sheetId, row, col, text),
    clearContents(sheetId, ranges) {
      for (const range of ranges) {
        touchChanges(revisions, engine().clearCells(sheetId, range));
        touchRange(revisions, sheetId, range);
      }
    },
    setStyleId(sheetId, row, col, id) {
      setStyleIdAt(sheet(sheetId), row, col, id);
      revisions.touchRows(sheetId, [row]);
    },
    setColStyle(sheetId, col, id) {
      const styles = sheet(sheetId).colStyles;
      if (id === null) styles.delete(col);
      else styles.set(col, id);
      revisions.touchSheet(sheetId);
    },
    setRowStyle(sheetId, row, id) {
      const styles = sheet(sheetId).rowStyles;
      if (id === null) styles.delete(row);
      else styles.set(row, id);
      revisions.touchRows(sheetId, [row]);
    },
    patchStyle: (sheetId, ranges, patch) => patchStyles(tx, sheetId, ranges, patch),
    setColWidth(sheetId, col, width) {
      const widths = sheet(sheetId).colWidths;
      if (width === null) widths.delete(col);
      else widths.set(col, width);
      revisions.touchLayout(sheetId);
    },
    setRowHeight(sheetId, row, height) {
      const heights = sheet(sheetId).rowHeights;
      if (height === null) heights.delete(row);
      else heights.set(row, height);
      revisions.touchLayout(sheetId);
    },
    setHidden(sheetId, axis, indices, hidden) {
      const target = sheet(sheetId);
      const set = axis === 'rows' ? target.hiddenRows : target.hiddenCols;
      for (const index of indices) {
        if (hidden) set.add(index);
        else set.delete(index);
      }
      if (axis === 'rows') touchChanges(revisions, engine().rowsHidden());
      revisions.touchLayout(sheetId);
    },
    setMerges(sheetId, merges) {
      sheet(sheetId).merges = merges.map((merge) => ({ ...merge }));
      revisions.touchSheet(sheetId);
    },
    defineName(definition) {
      touchChanges(revisions, engine().defineName(definition));
    },
    deleteName(name, scope) {
      touchChanges(revisions, engine().deleteName(name, scope));
    },
    updateSheet(sheetId, patch) {
      Object.assign(sheet(sheetId), patch);
      revisions.touchLayout(sheetId);
    },
    structure(change) {
      const result = change(engine());
      for (const each of workbook().sheets) revisions.touchLayout(each.id);
      return result;
    },
    touch(sheetId, rows) {
      if (rows) revisions.touchRows(sheetId, rows);
      else revisions.touchSheet(sheetId);
    },
    record() {
      // Nothing records through a plain Tx.
    },
  };
  return tx;
}
