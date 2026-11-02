import {
  MAX_COLS,
  MAX_ROWS,
  rangeContains,
  rangesOverlap,
  type CellRef,
  type RangeRef,
} from '../model/address';
import {
  forEachCellIn,
  hasContent,
  isEmptyCell,
  putCell,
  removeCell,
  type Cell,
} from '../model/cells';
import type { Outline } from '../model/outline';
import type { Sheet } from '../model/sheet';

import { shiftRange, type ShiftEdit } from './adjust';

/** Items pinned to one cell, as notes are, where they go when rows or columns come and go. */
function shiftPinned<T extends CellRef>(items: T[], edit: ShiftEdit): T[] {
  return items.flatMap((item) => {
    const at = shiftRange(
      { top: item.row, left: item.col, bottom: item.row, right: item.col },
      edit,
    );
    if (!at) return [];
    return at.top === item.row && at.left === item.col
      ? [item]
      : [{ ...item, row: at.top, col: at.left }];
  });
}

/**
 * Items pinned to one cell moved with the cells of `from` to `dest`: those
 * inside `from` go along, and those already in `dest` are pasted over.
 */
function movePinned<T extends CellRef>(
  source: T[] | undefined,
  target: T[] | undefined,
  from: RangeRef,
  dest: RangeRef,
): [T[], T[]] {
  const inside = (item: T) => rangeContains(from, item.row, item.col);
  const moved = (source ?? []).filter(inside).map((item) => ({
    ...item,
    row: item.row - from.top + dest.top,
    col: item.col - from.left + dest.left,
  }));
  const kept = (source ?? []).filter((item) => !inside(item));
  const landed = source === target ? kept : (target ?? []);
  return [kept, [...landed.filter((item) => !rangeContains(dest, item.row, item.col)), ...moved]];
}

/**
 * Where a row or column index goes when rows or columns are inserted or
 * deleted: undefined when it is deleted or pushed off the sheet.
 */
function shiftIndex(index: number, edit: ShiftEdit): number | undefined {
  const max = edit.axis === 'rows' ? MAX_ROWS : MAX_COLS;
  if (index < edit.at) return index;
  if (edit.type === 'insert') return index + edit.count < max ? index + edit.count : undefined;
  if (index < edit.at + edit.count) return undefined;
  return index - edit.count;
}

function shiftMap<T>(map: Map<number, T>, edit: ShiftEdit): Map<number, T> {
  const result = new Map<number, T>();
  for (const [index, value] of map) {
    const moved = shiftIndex(index, edit);
    if (moved !== undefined) result.set(moved, value);
  }
  return result;
}

function shiftSet(set: Set<number>, edit: ShiftEdit): Set<number> {
  const result = new Set<number>();
  for (const index of set) {
    const moved = shiftIndex(index, edit);
    if (moved !== undefined) result.add(moved);
  }
  return result;
}

/**
 * Moves an outline's levels and collapsed summaries with their rows (or
 * columns). Rows inserted inside a group join it, as in Excel: at the
 * shallower level of the rows either side.
 */
function shiftOutline(outline: Outline, edit: ShiftEdit): void {
  const rows = edit.axis === 'rows';
  const levels = rows ? outline.rows : outline.cols;
  const next = shiftMap(levels, edit);
  if (edit.type === 'insert') {
    const level = Math.min(levels.get(edit.at - 1) ?? 0, levels.get(edit.at) ?? 0);
    const max = rows ? MAX_ROWS : MAX_COLS;
    for (let index = edit.at; level && index < edit.at + edit.count && index < max; index++)
      next.set(index, level);
  }
  if (rows) {
    outline.rows = next;
    outline.collapsedRows = shiftSet(outline.collapsedRows, edit);
  } else {
    outline.cols = next;
    outline.collapsedCols = shiftSet(outline.collapsedCols, edit);
  }
}

/**
 * Inserts or deletes rows or columns of a sheet's data: cells, and for
 * whole rows or columns their sizes, hidden flags, outline and styles too. Merged
 * areas and links move, grow and shrink like references; merged areas go
 * when they shrink to one cell. Formulas are left as they are; adjust them first.
 */
export function shiftSheet(sheet: Sheet, edit: ShiftEdit): void {
  const rows = edit.axis === 'rows';
  const { span } = edit;
  const moving: [number, number, Cell][] = [];
  for (const [row, cols] of sheet.cells)
    for (const [col, cell] of cols) {
      const other = rows ? col : row;
      if (span && (other < span.start || other > span.end)) continue;
      const index = rows ? row : col;
      if (index < edit.at) continue;
      moving.push([row, col, cell]);
    }
  for (const [row, col] of moving) removeCell(sheet, row, col);
  for (const [row, col, cell] of moving) {
    const index = shiftIndex(rows ? row : col, edit);
    if (index === undefined) continue;
    if (rows) putCell(sheet, index, col, cell);
    else putCell(sheet, row, index, cell);
  }
  if (!span) {
    if (rows) {
      sheet.rowHeights = shiftMap(sheet.rowHeights, edit);
      sheet.rowStyles = shiftMap(sheet.rowStyles, edit);
      sheet.hiddenRows = shiftSet(sheet.hiddenRows, edit);
      if (sheet.filteredRows) sheet.filteredRows = shiftSet(sheet.filteredRows, edit);
    } else {
      sheet.colWidths = shiftMap(sheet.colWidths, edit);
      sheet.colStyles = shiftMap(sheet.colStyles, edit);
      sheet.hiddenCols = shiftSet(sheet.hiddenCols, edit);
    }
    if (sheet.outline) shiftOutline(sheet.outline, edit);
  }
  sheet.merges = sheet.merges.flatMap((merge) => {
    const moved = shiftRange(merge, edit);
    if (!moved || (moved.top === moved.bottom && moved.left === moved.right)) return [];
    return [moved];
  });
  if (sheet.hyperlinks)
    sheet.hyperlinks = sheet.hyperlinks.flatMap((link) => {
      const range = shiftRange(link.range, edit);
      return range ? [range === link.range ? link : { ...link, range }] : [];
    });
  if (sheet.notes) sheet.notes = shiftPinned(sheet.notes, edit);
  if (sheet.comments) sheet.comments = shiftPinned(sheet.comments, edit);
}

/**
 * Cuts the cells of `from` on one sheet and pastes them at `toRow`,
 * `toCol` on another (or the same), replacing what was there, merges,
 * links and notes included. Formulas are left as they are; adjust them first.
 */
export function moveCells(
  source: Sheet,
  from: RangeRef,
  target: Sheet,
  toRow: number,
  toCol: number,
): void {
  const dRow = toRow - from.top;
  const dCol = toCol - from.left;
  const dest = {
    top: toRow,
    left: toCol,
    bottom: from.bottom + dRow,
    right: from.right + dCol,
  };
  const moving: [number, number, Cell][] = [];
  forEachCellIn(source, from, (cell, row, col) => moving.push([row, col, cell]));
  for (const [row, col] of moving) removeCell(source, row, col);
  const replaced: [number, number][] = [];
  forEachCellIn(target, dest, (_cell, row, col) => replaced.push([row, col]));
  for (const [row, col] of replaced) removeCell(target, row, col);
  for (const [row, col, cell] of moving) putCell(target, row + dRow, col + dCol, cell);

  const within = (merge: RangeRef) =>
    merge.top >= from.top &&
    merge.bottom <= from.bottom &&
    merge.left >= from.left &&
    merge.right <= from.right;
  const movedMerges = source.merges.filter(within).map((merge) => ({
    top: merge.top + dRow,
    left: merge.left + dCol,
    bottom: merge.bottom + dRow,
    right: merge.right + dCol,
  }));
  source.merges = source.merges.filter((merge) => !within(merge));
  target.merges = [...target.merges.filter((merge) => !rangesOverlap(merge, dest)), ...movedMerges];
  if (source.notes || target.notes)
    [source.notes, target.notes] = movePinned(source.notes, target.notes, from, dest);
  if (source.comments || target.comments)
    [source.comments, target.comments] = movePinned(source.comments, target.comments, from, dest);
  if (!source.hyperlinks && !target.hyperlinks) return;
  const movedLinks = (source.hyperlinks ?? [])
    .filter((link) => within(link.range))
    .map((link) => ({
      ...link,
      range: {
        top: link.range.top + dRow,
        left: link.range.left + dCol,
        bottom: link.range.bottom + dRow,
        right: link.range.right + dCol,
      },
    }));
  source.hyperlinks = (source.hyperlinks ?? []).filter((link) => !within(link.range));
  target.hyperlinks = [
    ...(target.hyperlinks ?? []).filter((link) => !rangesOverlap(link.range, dest)),
    ...movedLinks,
  ];
}

/**
 * Empties every spilled value and forgets every spill, so the next
 * calculation spills afresh where the formulas now are.
 */
export function clearSpills(sheet: Sheet): void {
  const emptied: [number, number][] = [];
  for (const [row, cols] of sheet.cells)
    for (const [col, cell] of cols) {
      delete cell.spill;
      if (!cell.spillFrom) continue;
      delete cell.spillFrom;
      cell.value = null;
      if (isEmptyCell(cell)) emptied.push([row, col]);
    }
  for (const [row, col] of emptied) removeCell(sheet, row, col);
}

/**
 * Whether inserting would push cells with content off the sheet's far
 * edge, which Excel refuses to do rather than lose them.
 */
export function wouldPushOff(sheet: Sheet, edit: ShiftEdit): boolean {
  if (edit.type !== 'insert') return false;
  const rows = edit.axis === 'rows';
  const edge = (rows ? MAX_ROWS : MAX_COLS) - edit.count;
  const range = rows
    ? {
        top: edge,
        bottom: MAX_ROWS - 1,
        left: edit.span?.start ?? 0,
        right: edit.span?.end ?? MAX_COLS - 1,
      }
    : {
        left: edge,
        right: MAX_COLS - 1,
        top: edit.span?.start ?? 0,
        bottom: edit.span?.end ?? MAX_ROWS - 1,
      };
  const state = { found: false };
  forEachCellIn(sheet, range, (cell) => {
    state.found = hasContent(cell);
    return !state.found;
  });
  return state.found;
}
