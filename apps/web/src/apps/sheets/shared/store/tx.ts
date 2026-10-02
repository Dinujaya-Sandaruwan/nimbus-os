import { type Changes, type CellInput, type Engine } from '../engine/engine';
import { parseInput } from '../format/parseInput';
import { type RangeRef } from '../model/address';
import { forEachCellIn, getCell } from '../model/cells';
import { type Sheet } from '../model/sheet';
import { setStyleIdAt, styleIdAt } from '../model/styleAt';
import { getStyle, patchStyle, type CellStyle } from '../model/styles';
import { sheetById, type Workbook } from '../model/workbook';

import { type Revisions } from './revisions';
import { isWholeColumns, isWholeRows } from './selection';

/** A style change: fields to set, or a function of each cell's style giving them. */
export type StylePatch = Partial<CellStyle> | ((style: Readonly<CellStyle>) => Partial<CellStyle>);

/** Sheet settings a transaction may change directly. */
export type SheetPatch = Partial<
  Pick<
    Sheet,
    'tabColor' | 'visibility' | 'freeze' | 'showGridlines' | 'defaultColWidth' | 'defaultRowHeight'
  >
>;

/**
 * What a transaction edits a workbook through. Every change to a workbook
 * goes through one of these, inside `store.transact`, so that the grid
 * redraws what changed and (see history.ts) it can be undone.
 *
 * Changes to cells' contents recalculate once, when the transaction ends;
 * values read inside it may be stale.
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
  /**
   * Runs a change that reshapes the workbook through the engine, such as
   * inserting rows or deleting a sheet; everything is redrawn after.
   */
  structure<T>(change: (engine: Engine) => T): T;
  /** Says rows of a sheet need drawing again, for changes made some other way; all of them without `rows`. */
  touch(sheetId: number, rows?: Iterable<number>): void;
}

/** The pieces a transaction works with, handed over by the store. */
export interface TxContext {
  engine: () => Engine;
  revisions: Revisions;
}

function sheetOf(workbook: Workbook, sheetId: number): Sheet {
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

/** Builds the Tx a transaction edits through. */
export function createTx(context: TxContext): Tx {
  const { revisions } = context;
  const engine = () => context.engine();
  const workbook = () => engine().workbook;
  const touchRange = (sheetId: number, range: RangeRef) => {
    if (range.bottom - range.top > 5000) revisions.touchSheet(sheetId);
    else {
      const rows: number[] = [];
      for (let row = range.top; row <= range.bottom; row++) rows.push(row);
      revisions.touchRows(sheetId, rows);
    }
  };

  const tx: Tx = {
    get engine() {
      return engine();
    },
    get workbook() {
      return workbook();
    },
    setCell(sheetId, row, col, input) {
      engine().setCell(sheetId, row, col, input);
      revisions.touchRows(sheetId, [row]);
    },
    enter(sheetId, row, col, text) {
      const book = workbook();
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
    },
    clearContents(sheetId, ranges) {
      for (const range of ranges) {
        engine().clearCells(sheetId, range);
        touchRange(sheetId, range);
      }
    },
    setStyleId(sheetId, row, col, id) {
      setStyleIdAt(sheetOf(workbook(), sheetId), row, col, id);
      revisions.touchRows(sheetId, [row]);
    },
    patchStyle(sheetId, ranges, patch) {
      const book = workbook();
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
        if (cols) {
          for (let col = range.left; col <= range.right; col++)
            sheet.colStyles.set(col, next(sheet.colStyles.get(col) ?? 0));
          // Rows with a style of their own would cover the column's: their cells get it.
          if (!rows)
            for (const [row] of sheet.rowStyles)
              for (let col = range.left; col <= range.right; col++)
                if (!getCell(sheet, row, col))
                  setStyleIdAt(sheet, row, col, next(sheet.rowStyles.get(row) ?? 0));
        }
        if (rows) {
          for (let row = range.top; row <= range.bottom; row++)
            sheet.rowStyles.set(row, next(sheet.rowStyles.get(row) ?? 0));
        }
        if (cols || rows) {
          forEachCellIn(sheet, range, (cell, row, col) => {
            if (cell.style !== undefined) setStyleIdAt(sheet, row, col, next(cell.style));
          });
          revisions.touchSheet(sheetId);
          continue;
        }
        for (let row = range.top; row <= range.bottom; row++)
          for (let col = range.left; col <= range.right; col++)
            setStyleIdAt(sheet, row, col, next(styleIdAt(sheet, row, col)));
        touchRange(sheetId, range);
      }
    },
    setColWidth(sheetId, col, width) {
      const sheet = sheetOf(workbook(), sheetId);
      if (width === null) sheet.colWidths.delete(col);
      else sheet.colWidths.set(col, width);
      revisions.touchLayout(sheetId);
    },
    setRowHeight(sheetId, row, height) {
      const sheet = sheetOf(workbook(), sheetId);
      if (height === null) sheet.rowHeights.delete(row);
      else sheet.rowHeights.set(row, height);
      revisions.touchLayout(sheetId);
    },
    setHidden(sheetId, axis, indices, hidden) {
      const sheet = sheetOf(workbook(), sheetId);
      const set = axis === 'rows' ? sheet.hiddenRows : sheet.hiddenCols;
      for (const index of indices) {
        if (hidden) set.add(index);
        else set.delete(index);
      }
      revisions.touchLayout(sheetId);
    },
    setMerges(sheetId, merges) {
      sheetOf(workbook(), sheetId).merges = merges.map((merge) => ({ ...merge }));
      revisions.touchSheet(sheetId);
    },
    updateSheet(sheetId, patch) {
      Object.assign(sheetOf(workbook(), sheetId), patch);
      revisions.touchLayout(sheetId);
    },
    structure(change) {
      const result = change(engine());
      for (const sheet of workbook().sheets) revisions.touchLayout(sheet.id);
      return result;
    },
    touch(sheetId, rows) {
      if (rows) revisions.touchRows(sheetId, rows);
      else revisions.touchSheet(sheetId);
    },
  };
  return tx;
}
