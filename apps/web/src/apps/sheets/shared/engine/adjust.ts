import { MAX_COLS, MAX_ROWS, type A1Ref, type RangeRef } from '../model/address';

import { mapTree, type Node, type RefNode } from './ast';
import { parseFormula } from './parser';
import { printFormula } from './printer';

/** Which way rows or columns are inserted or deleted. */
export type Axis = 'rows' | 'cols';

/**
 * Rows or columns inserted or deleted on one sheet. With `span`, only the
 * cells in those columns (for rows) or rows (for columns) shift, as Insert
 * Cells > Shift cells down does; without it whole rows or columns go.
 */
export interface ShiftEdit {
  type: 'insert' | 'delete';
  sheetId: number;
  axis: Axis;
  /** The first row or column inserted or deleted. */
  at: number;
  count: number;
  span?: { start: number; end: number };
}

/** Cut and paste: the cells of `from` go to `toRow`, `toCol` on sheet `toSheetId`. */
export interface MoveEdit {
  type: 'move';
  sheetId: number;
  sheetName: string;
  from: RangeRef;
  toSheetId: number;
  toSheetName: string;
  toRow: number;
  toCol: number;
}

/** A sheet renamed, or deleted (`to` undefined); `order` is every sheet's name, before. */
export interface SheetEdit {
  type: 'sheet';
  from: string;
  to: string | undefined;
  order: readonly string[];
}

export type StructuralEdit = ShiftEdit | MoveEdit | SheetEdit;

/** Where a formula (or defined name) lives, to resolve the sheets its references mean. */
export interface FormulaPlace {
  /** The sheet references without a sheet name mean; undefined in a workbook-wide name. */
  sheetId: number | undefined;
  sheetIdOf(name: string): number | undefined;
  /** For a move: the formula itself is among the cells moved. */
  moving?: boolean;
}

const REF_ERROR: Node = { type: 'error', code: '#REF!' };

/**
 * Rewrites a formula's references for a structural edit, as Excel does:
 * they follow the cells they point at, ranges grow and shrink with rows
 * inserted or deleted inside them, and a reference whose cells are all
 * gone becomes #REF!. Gives back the same tree when nothing changed.
 */
export function adjustFormula(ast: Node, place: FormulaPlace, edit: StructuralEdit): Node {
  return mapTree(ast, (node) => {
    if (edit.type === 'sheet') return renameInNode(node, edit);
    if (node.type !== 'ref' || node.sheetEnd !== undefined) return node;
    const sheetId = node.sheet === undefined ? place.sheetId : place.sheetIdOf(node.sheet);
    if (sheetId === undefined) return node;
    if (edit.type === 'move') return moveRef(node, sheetId, place, edit);
    if (sheetId !== edit.sheetId) return node;
    const range = shiftRange(node.ref, edit);
    if (!range) return REF_ERROR;
    return range === node.ref ? node : { ...node, ref: { ...node.ref, ...range } };
  });
}

/** Adjusts formula text (without `=`) for an edit; text it can't read comes back as it was. */
export function adjustFormulaText(text: string, place: FormulaPlace, edit: StructuralEdit): string {
  const parsed = parseFormula(text);
  if (!parsed.ok) return text;
  const adjusted = adjustFormula(parsed.ast, place, edit);
  return adjusted === parsed.ast ? text : printFormula(adjusted);
}

/**
 * Where an area ends up after rows or columns are inserted or deleted:
 * the same object when it is untouched, undefined when all its cells are
 * deleted. Also used for merged areas.
 */
export function shiftRange(range: RangeRef, edit: ShiftEdit): RangeRef | undefined {
  const rows = edit.axis === 'rows';
  const max = rows ? MAX_ROWS : MAX_COLS;
  const lo = rows ? range.top : range.left;
  const hi = rows ? range.bottom : range.right;
  // Whole columns don't move when rows come and go, nor whole rows with columns.
  if (lo === 0 && hi === max - 1) return range;
  if (edit.span) {
    const otherLo = rows ? range.left : range.top;
    const otherHi = rows ? range.right : range.bottom;
    if (otherLo < edit.span.start || otherHi > edit.span.end) return range;
  }
  let newLo = lo;
  let newHi = hi;
  if (edit.type === 'insert') {
    if (lo >= edit.at) newLo = lo + edit.count;
    if (hi >= edit.at) newHi = Math.min(hi + edit.count, max - 1);
    if (newLo > max - 1) return undefined;
  } else {
    const end = edit.at + edit.count - 1;
    if (lo >= edit.at && hi <= end) return undefined;
    newLo = lo > end ? lo - edit.count : Math.min(lo, edit.at);
    newHi = hi > end ? hi - edit.count : hi >= edit.at ? edit.at - 1 : hi;
  }
  if (newLo === lo && newHi === hi) return range;
  return rows
    ? { top: newLo, left: range.left, bottom: newHi, right: range.right }
    : { top: range.top, left: newLo, bottom: range.bottom, right: newHi };
}

function within(inner: RangeRef, outer: RangeRef): boolean {
  return (
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom &&
    inner.left >= outer.left &&
    inner.right <= outer.right
  );
}

/**
 * A reference after a cut and paste: one wholly inside the cut cells
 * moves with them; one wholly inside the cells pasted over loses them
 * (#REF!). A moved formula's other references keep pointing at the sheet
 * it came from.
 */
function moveRef(node: RefNode, sheetId: number, place: FormulaPlace, edit: MoveEdit): Node {
  const dRow = edit.toRow - edit.from.top;
  const dCol = edit.toCol - edit.from.left;
  const ref = node.ref;
  if (sheetId === edit.sheetId && within(ref, edit.from)) {
    const moved: A1Ref = {
      ...ref,
      top: ref.top + dRow,
      bottom: ref.bottom + dRow,
      left: ref.left + dCol,
      right: ref.right + dCol,
    };
    // Where the formula will live once moved, unqualified references mean that sheet.
    const home = place.moving ? edit.toSheetId : place.sheetId;
    const sheet = edit.toSheetId === home ? undefined : edit.toSheetName;
    return { type: 'ref', ...(sheet === undefined ? {} : { sheet }), ref: moved };
  }
  const dest = {
    top: edit.toRow,
    left: edit.toCol,
    bottom: edit.toRow + edit.from.bottom - edit.from.top,
    right: edit.toCol + edit.from.right - edit.from.left,
  };
  if (sheetId === edit.toSheetId && within(ref, dest)) return REF_ERROR;
  if (place.moving && node.sheet === undefined && edit.toSheetId !== edit.sheetId)
    return { ...node, sheet: edit.sheetName };
  return node;
}

/** Renames a sheet in references and qualified names, or turns references to it into #REF!. */
function renameInNode(node: Node, edit: SheetEdit): Node {
  const same = (name: string | undefined) => name?.toUpperCase() === edit.from.toUpperCase();
  if (node.type === 'name') {
    if (!same(node.sheet)) return node;
    return edit.to === undefined ? REF_ERROR : { ...node, sheet: edit.to };
  }
  if (node.type !== 'ref' || (!same(node.sheet) && !same(node.sheetEnd))) return node;
  if (edit.to !== undefined) {
    return {
      ...node,
      sheet: same(node.sheet) ? edit.to : node.sheet,
      ...(node.sheetEnd === undefined
        ? {}
        : { sheetEnd: same(node.sheetEnd) ? edit.to : node.sheetEnd }),
    };
  }
  if (node.sheetEnd === undefined) return REF_ERROR;
  // A 3D reference losing an end sheet ends at the next sheet in, as in Excel.
  const order = edit.order.map((name) => name.toUpperCase());
  const a = order.indexOf(node.sheet?.toUpperCase() ?? '');
  const b = order.indexOf(node.sheetEnd.toUpperCase());
  if (a < 0 || b < 0) return node;
  const [first, last] = a <= b ? [a, b] : [b, a];
  const deleted = order.indexOf(edit.from.toUpperCase());
  const start = deleted === first ? first + 1 : first;
  const end = deleted === last ? last - 1 : last;
  if (start > end) return REF_ERROR;
  const sheet = edit.order[start];
  const sheetEnd = edit.order[end];
  if (sheet === undefined || sheetEnd === undefined) return REF_ERROR;
  return start === end ? { type: 'ref', sheet, ref: node.ref } : { ...node, sheet, sheetEnd };
}
