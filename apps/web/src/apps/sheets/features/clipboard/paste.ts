import { translateFormula } from '../../shared/engine/translate';
import {
  MAX_COLS,
  MAX_ROWS,
  rangesOverlap,
  rangeToA1,
  rangeWithin,
  sheetPrefix,
  type RangeRef,
} from '../../shared/model/address';
import { forEachCellIn, getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { styleIdAt } from '../../shared/model/styleAt';
import { DEFAULT_STYLE, getStyle, styleId, type CellStyle } from '../../shared/model/styles';
import { cellError, type CellValue } from '../../shared/model/values';
import { sheetOf, type Tx } from '../../shared/store/tx';

import { clipAt, clipHasContent, clipStyleAt, type ClipCell, type Snapshot } from './snapshot';

/**
 * Putting a snapshot on a sheet, as Paste and Paste Special do: where it
 * lands, and what of it is pasted (everything, formulas, values, formats,
 * column widths...), combined with what's there by an operation if asked.
 */

/** What Paste Special pastes, as its Paste options name it. */
export type PasteWhat =
  | 'all'
  | 'formulas'
  | 'values'
  | 'formats'
  | 'comments'
  | 'validation'
  | 'allSourceTheme'
  | 'allExceptBorders'
  | 'columnWidths'
  | 'formulasAndNumberFormats'
  | 'valuesAndNumberFormats'
  | 'valuesAndSourceFormatting'
  | 'allMergingConditionalFormats';

/** How pasted numbers combine with those already there. */
export type PasteOperation = 'none' | 'add' | 'subtract' | 'multiply' | 'divide';

export interface PasteOptions {
  what?: PasteWhat;
  operation?: PasteOperation;
  /** Leaves cells where the copied cell is blank as they were. */
  skipBlanks?: boolean;
  /** Turns the copied cells on their side, rows becoming columns. */
  transpose?: boolean;
  /** Pastes formulas referring to the copied cells instead of what they hold. */
  link?: boolean;
  /** Gives the pasted columns the copied columns' widths too. */
  keepWidths?: boolean;
}

/** What's pasted alongside cells by other features, such as notes or validation. */
export interface ClipboardExtension {
  id: string;
  /** Which Paste Special choices take it: notes with Comments, rules with Validation... */
  kind: 'comments' | 'validation' | 'conditionalFormats' | 'other';
  /** What it keeps of `range` on a copy; undefined when it has nothing there. */
  copy: (workbook: Tx['workbook'], sheetId: number, range: RangeRef) => unknown;
  /** Puts what it copied on the pasted area, tiled over it as cells are. */
  paste: (tx: Tx, data: unknown, target: PasteTarget) => void;
}

/** Where a paste lands, for extensions to follow. */
export interface PasteTarget {
  sheetId: number;
  /** The whole area pasted over. */
  range: RangeRef;
  /** The size of one copy of what was copied, before transposing. */
  rows: number;
  cols: number;
  transpose: boolean;
  /** Whether existing conditional formats stay, merged with the pasted ones. */
  merge: boolean;
}

/** Excel's refusals. */
export const NOT_SAME_SHAPE =
  "The information cannot be pasted because the Copy area and the paste area aren't the same size and shape.";
export const NOT_SAME_SHAPE_CUT =
  "The information cannot be pasted because the Cut area and the paste area aren't the same size and shape.";
export const MERGED_CELL = "We can't do that to a merged cell.";

const CONTENT_MODES = new Set<PasteWhat>([
  'all',
  'formulas',
  'values',
  'allSourceTheme',
  'allExceptBorders',
  'formulasAndNumberFormats',
  'valuesAndNumberFormats',
  'valuesAndSourceFormatting',
  'allMergingConditionalFormats',
]);
const VALUE_MODES = new Set<PasteWhat>([
  'values',
  'valuesAndNumberFormats',
  'valuesAndSourceFormatting',
]);
const FORMAT_MODES = new Set<PasteWhat>([
  'all',
  'formats',
  'allSourceTheme',
  'allExceptBorders',
  'valuesAndSourceFormatting',
  'allMergingConditionalFormats',
]);
const NUMBER_FORMAT_MODES = new Set<PasteWhat>([
  'formulasAndNumberFormats',
  'valuesAndNumberFormats',
]);
const ALL_MODES = new Set<PasteWhat>([
  'all',
  'allSourceTheme',
  'allExceptBorders',
  'allMergingConditionalFormats',
]);

/** Whether an extension of `kind` pastes with `what`. */
export function extensionPastes(kind: ClipboardExtension['kind'], what: PasteWhat): boolean {
  if (kind === 'comments') return what === 'comments' || ALL_MODES.has(what);
  if (kind === 'validation') return what === 'validation' || ALL_MODES.has(what);
  if (kind === 'conditionalFormats')
    return what === 'formats' || what === 'valuesAndSourceFormatting' || ALL_MODES.has(what);
  return ALL_MODES.has(what);
}

/** Where a paste lands: the area and how many copies of the snapshot tile it. */
export interface PasteArea {
  range: RangeRef;
  down: number;
  across: number;
}

/**
 * Where `snapshot` pastes onto `dest`, as Excel decides it: from one cell
 * it takes the copied size; over a selection a whole number of times the
 * copied size, it repeats to fill it; otherwise the copied size from the
 * selection's corner. Whole columns must paste into row 1 and whole rows
 * into column A. A cut pastes only to one cell or the same size. Returns
 * Excel's message when it can't.
 */
export function pasteArea(
  snapshot: Snapshot,
  dest: RangeRef,
  options: { cut?: boolean; single?: boolean } = {},
): PasteArea | string {
  const refusal = options.cut ? NOT_SAME_SHAPE_CUT : NOT_SAME_SHAPE;
  const destRows = dest.bottom - dest.top + 1;
  const destCols = dest.right - dest.left + 1;
  const single = options.single ?? (destRows === 1 && destCols === 1);
  if ((snapshot.wholeCols && dest.top !== 0) || (snapshot.wholeRows && dest.left !== 0))
    return refusal;
  let down = 1;
  let across = 1;
  if (!single) {
    if (options.cut) {
      if (destRows !== snapshot.rows || destCols !== snapshot.cols) return refusal;
    } else {
      if (destRows % snapshot.rows === 0) down = destRows / snapshot.rows;
      if (destCols % snapshot.cols === 0) across = destCols / snapshot.cols;
    }
  }
  const range = {
    top: dest.top,
    left: dest.left,
    bottom: dest.top + snapshot.rows * down - 1,
    right: dest.left + snapshot.cols * across - 1,
  };
  if (range.bottom >= MAX_ROWS || range.right >= MAX_COLS) return refusal;
  return { range, down, across };
}

/** Whether pasting over `range` would cut through a merged cell, which Excel won't do. */
export function splitsMerge(sheet: Sheet, range: RangeRef): boolean {
  return sheet.merges.some((merge) => rangesOverlap(merge, range) && !rangeWithin(merge, range));
}

/** The number a value counts as in an operation, or undefined for text and errors. */
function operand(value: CellValue): number | undefined {
  if (value === null) return 0;
  return typeof value === 'number' ? value : undefined;
}

const SIGN: Record<Exclude<PasteOperation, 'none'>, string> = {
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
};

function operate(operation: Exclude<PasteOperation, 'none'>, a: number, b: number): CellValue {
  switch (operation) {
    case 'add':
      return a + b;
    case 'subtract':
      return a - b;
    case 'multiply':
      return a * b;
    case 'divide':
      return b === 0 ? cellError('#DIV/0!') : a / b;
  }
}

/** A formula as text Excel would print: numbers as they are, wrapped when needed. */
const term = (formula: string | undefined, value: number) =>
  formula === undefined ? String(value) : `(${formula})`;

/** The formula linking to a copied cell, as Paste Link writes it. */
function linkFormula(snapshot: Snapshot, sheet: Sheet, r: number, c: number): string {
  const ref = rangeToA1(
    {
      top: snapshot.top + r,
      left: snapshot.left + c,
      bottom: snapshot.top + r,
      right: snapshot.left + c,
    },
    snapshot.rows === 1 && snapshot.cols === 1,
  );
  const prefix =
    snapshot.sheetName === undefined || snapshot.sheetName === sheet.name
      ? ''
      : sheetPrefix(snapshot.sheetName);
  return prefix + ref;
}

interface Context {
  tx: Tx;
  sheet: Sheet;
  snapshot: Snapshot;
  what: PasteWhat;
  operation: PasteOperation;
  skipBlanks: boolean;
  link: boolean;
  /** Snapshot style index to the workbook's id, interned once each. */
  ids: Map<number, number>;
}

function workbookStyle(context: Context, index: number): number {
  let id = context.ids.get(index);
  if (id === undefined) {
    id = styleId(context.tx.workbook.styles, context.snapshot.styles[index] ?? DEFAULT_STYLE);
    context.ids.set(index, id);
  }
  return id;
}

/** Puts a copied cell's contents in a cell, as the paste's mode and operation say. */
function pasteContent(
  context: Context,
  clip: ClipCell | undefined,
  r: number,
  c: number,
  row: number,
  col: number,
): void {
  const { tx, sheet, snapshot, operation } = context;
  const sheetId = sheet.id;
  if (context.link) {
    tx.setCell(sheetId, row, col, { formula: linkFormula(snapshot, sheet, r, c) });
    return;
  }
  const asValue = VALUE_MODES.has(context.what);
  const formula =
    clip?.formula === undefined || asValue
      ? undefined
      : translateFormula(clip.formula, row - clip.row, col - clip.col);
  if (operation === 'none') {
    if (clip?.text !== undefined) tx.enter(sheetId, row, col, clip.text);
    else if (formula !== undefined) tx.setCell(sheetId, row, col, { formula });
    else tx.setCell(sheetId, row, col, clip?.value ?? null);
    return;
  }
  if (!clipHasContent(clip)) return;
  const source = clip?.text !== undefined ? clip.text : (clip?.value ?? null);
  const sourceNumber =
    clip?.text !== undefined && /^-?\d+(\.\d+)?$/.test(clip.text.trim())
      ? Number(clip.text)
      : operand(source);
  if (sourceNumber === undefined && formula === undefined) {
    // Text, logicals and errors replace what's there.
    if (clip?.text !== undefined) tx.enter(sheetId, row, col, clip.text);
    else tx.setCell(sheetId, row, col, source);
    return;
  }
  const existing = getCell(sheet, row, col);
  const destFormula = existing?.formula;
  const destNumber = operand(existing?.value ?? null);
  if (destFormula === undefined && destNumber === undefined) return;
  if (formula === undefined && destFormula === undefined) {
    tx.setCell(sheetId, row, col, operate(operation, destNumber ?? 0, sourceNumber ?? 0));
    return;
  }
  tx.setCell(sheetId, row, col, {
    formula: `${term(destFormula, destNumber ?? 0)}${SIGN[operation]}${term(formula, sourceNumber ?? 0)}`,
  });
}

/** Gives a cell a copied cell's formatting, as much of it as the paste's mode takes. */
function pasteFormat(context: Context, index: number, row: number, col: number): void {
  const { tx, sheet, what } = context;
  const table = tx.workbook.styles;
  const current = styleIdAt(sheet, row, col);
  let id: number;
  if (NUMBER_FORMAT_MODES.has(what)) {
    const numFmt = (context.snapshot.styles[index] ?? DEFAULT_STYLE).numFmt;
    const style = getStyle(table, current);
    if (style.numFmt === numFmt) return;
    id = styleId(table, { ...style, numFmt });
  } else if (what === 'allExceptBorders') {
    const own = getStyle(table, current);
    const copied: CellStyle = { ...(context.snapshot.styles[index] ?? DEFAULT_STYLE) };
    copied.borderTop = own.borderTop;
    copied.borderBottom = own.borderBottom;
    copied.borderLeft = own.borderLeft;
    copied.borderRight = own.borderRight;
    copied.borderDiagonalUp = own.borderDiagonalUp;
    copied.borderDiagonalDown = own.borderDiagonalDown;
    id = styleId(table, copied);
  } else id = workbookStyle(context, index);
  if (id !== current) tx.setStyleId(sheet.id, row, col, id);
}

/** Cells more than this paste only where something is, so a whole column doesn't visit a million. */
const VISIT_EVERY_CELL = 250_000;

/**
 * Pastes `snapshot` over an area found by `pasteArea`, as Paste Special
 * with `options` does (everything when none are given). Refusals are the
 * caller's to check first: `pasteArea` for the shape, `splitsMerge` for
 * merged cells. Selects nothing; the caller selects the area.
 */
export function applyPaste(
  tx: Tx,
  sheetId: number,
  snapshot: Snapshot,
  area: PasteArea,
  options: PasteOptions = {},
  extensions: readonly ClipboardExtension[] = [],
): void {
  const what = options.what ?? 'all';
  const sheet = sheetOf(tx.workbook, sheetId);
  const context: Context = {
    tx,
    sheet,
    snapshot,
    what,
    operation: options.link ? 'none' : (options.operation ?? 'none'),
    skipBlanks: options.skipBlanks ?? false,
    link: options.link ?? false,
    ids: new Map(),
  };
  const { range, down, across } = area;
  const contents = CONTENT_MODES.has(what) || context.link;
  const formats = !context.link && (FORMAT_MODES.has(what) || NUMBER_FORMAT_MODES.has(what));
  const lines = !context.link && FORMAT_MODES.has(what) && what !== 'allExceptBorders';

  if (lines) {
    // Whole columns and rows bring their own formatting, for cells filled in later.
    for (let j = 0; j < across; j++)
      if (snapshot.wholeCols)
        for (let c = 0; c < snapshot.cols; c++) {
          const index = snapshot.colStyles.get(c);
          tx.setColStyle(
            sheetId,
            range.left + j * snapshot.cols + c,
            index === undefined ? null : workbookStyle(context, index),
          );
        }
    for (let i = 0; i < down; i++)
      if (snapshot.wholeRows)
        for (let r = 0; r < snapshot.rows; r++) {
          const index = snapshot.rowStyles.get(r);
          tx.setRowStyle(
            sheetId,
            range.top + i * snapshot.rows + r,
            index === undefined ? null : workbookStyle(context, index),
          );
        }
  }

  const visit = (r: number, c: number, row: number, col: number) => {
    const clip = clipAt(snapshot, r, c);
    if (context.skipBlanks && !clipHasContent(clip)) return;
    if (contents) pasteContent(context, clip, r, c, row, col);
    if (formats) pasteFormat(context, clipStyleAt(snapshot, r, c), row, col);
  };

  if (contents || formats) {
    const size = (range.bottom - range.top + 1) * (range.right - range.left + 1);
    if (size <= VISIT_EVERY_CELL) {
      for (let row = range.top; row <= range.bottom; row++)
        for (let col = range.left; col <= range.right; col++)
          visit((row - range.top) % snapshot.rows, (col - range.left) % snapshot.cols, row, col);
    } else {
      // Where the snapshot has cells, and where the sheet has cells to replace.
      const places = new Set<string>();
      const add = (row: number, col: number) => places.add(`${String(row)},${String(col)}`);
      for (const [r, line] of snapshot.cells)
        for (const c of line.keys())
          for (let i = 0; i < down; i++)
            for (let j = 0; j < across; j++)
              add(range.top + i * snapshot.rows + r, range.left + j * snapshot.cols + c);
      forEachCellIn(sheet, range, (_cell, row, col) => {
        add(row, col);
      });
      for (const place of places) {
        const [row, col] = place.split(',').map(Number) as [number, number];
        visit((row - range.top) % snapshot.rows, (col - range.left) % snapshot.cols, row, col);
      }
    }
  }

  if (lines) {
    const merges = sheet.merges.filter((merge) => !rangeWithin(merge, range));
    for (let i = 0; i < down; i++)
      for (let j = 0; j < across; j++)
        for (const merge of snapshot.merges) {
          const dRow = range.top + i * snapshot.rows;
          const dCol = range.left + j * snapshot.cols;
          merges.push({
            top: merge.top + dRow,
            bottom: merge.bottom + dRow,
            left: merge.left + dCol,
            right: merge.right + dCol,
          });
        }
    if (merges.length !== sheet.merges.length || snapshot.merges.length)
      tx.setMerges(sheetId, merges);
  }

  const widths = what === 'columnWidths' || options.keepWidths || (lines && snapshot.wholeCols);
  if (widths)
    for (let j = 0; j < across; j++)
      for (let c = 0; c < snapshot.cols; c++)
        tx.setColWidth(
          sheetId,
          range.left + j * snapshot.cols + c,
          snapshot.colWidths.get(c) ?? null,
        );
  if (lines && snapshot.wholeRows)
    for (let i = 0; i < down; i++)
      for (let r = 0; r < snapshot.rows; r++)
        tx.setRowHeight(
          sheetId,
          range.top + i * snapshot.rows + r,
          snapshot.rowHeights.get(r) ?? null,
        );

  for (const extension of extensions) {
    const data = snapshot.extras[extension.id];
    if (data === undefined || !extensionPastes(extension.kind, what)) continue;
    extension.paste(tx, data, {
      sheetId,
      range,
      rows: options.transpose ? snapshot.cols : snapshot.rows,
      cols: options.transpose ? snapshot.rows : snapshot.cols,
      transpose: options.transpose ?? false,
      merge: what === 'allMergingConditionalFormats',
    });
  }
}
