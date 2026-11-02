import { rangeContains, type RangeRef } from '../../shared/model/address';
import { forEachCellIn } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { DEFAULT_STYLE, getStyle, type CellStyle } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';
import type { Workbook } from '../../shared/model/workbook';
import { isWholeColumns, isWholeRows } from '../../shared/store/selection';

import { transposeFormula } from './transpose';

/**
 * What Copy and Cut take: the copied cells as they were, kept apart from
 * the workbook so later edits don't change what pastes, and so another
 * Sheets window can paste them too. Positions are relative to the copied
 * area's top-left; each cell remembers where it came from, so its formula
 * shifts by how far it moves.
 */

/** One copied cell. */
export interface ClipCell {
  /** Where it was copied from, for shifting its formula. */
  row: number;
  col: number;
  value: CellValue;
  /** The formula without `=`; absent for constants. */
  formula?: string;
  /**
   * Text to enter as if typed, for cells pasted from another app, which
   * read numbers, dates and formulas the way typing does.
   */
  text?: string;
  /** Index into the snapshot's styles; 0 is Normal. */
  style: number;
}

export interface Snapshot {
  rows: number;
  cols: number;
  /** The sheet the cells came from, by name, for Paste Link; absent for another app's. */
  sheetName?: string;
  /** Where the copied area started on its sheet. */
  top: number;
  left: number;
  /** Cells holding something or styled, by relative row and column. */
  cells: Map<number, Map<number, ClipCell>>;
  /** The styles cells point at; the first is always Normal. */
  styles: Readonly<CellStyle>[];
  /** Styles of whole rows and columns crossing the area, for its empty cells. */
  rowStyles: Map<number, number>;
  colStyles: Map<number, number>;
  /** Merged areas inside the copied area, relative to it. */
  merges: RangeRef[];
  /** Column widths and row heights in pixels, where they aren't the sheet's default. */
  colWidths: Map<number, number>;
  rowHeights: Map<number, number>;
  /** Whether whole columns or rows were copied, whose widths or heights paste with them. */
  wholeCols: boolean;
  wholeRows: boolean;
  /** What other features copied alongside (notes, validation...), by their id. */
  extras: Record<string, unknown>;
}

/** Interns styles into a snapshot's list, so each is kept once. */
function styleList(): {
  styles: Readonly<CellStyle>[];
  add: (style: Readonly<CellStyle>) => number;
} {
  const styles: Readonly<CellStyle>[] = [DEFAULT_STYLE];
  const ids = new Map<Readonly<CellStyle>, number>([[DEFAULT_STYLE, 0]]);
  return {
    styles,
    add: (style) => {
      let id = ids.get(style);
      if (id === undefined) {
        id = styles.length;
        styles.push(style);
        ids.set(style, id);
      }
      return id;
    },
  };
}

/** The value a cell copies as: a spilled value is part of its formula's result, else a constant. */
function copiedCell(
  range: RangeRef,
  cell: { value: CellValue; formula?: string; spillFrom?: { row: number; col: number } },
): Pick<ClipCell, 'value' | 'formula'> | null {
  if (cell.spillFrom) {
    // Copied with its formula, the formula spills it again; copied alone, it's a value.
    if (rangeContains(range, cell.spillFrom.row, cell.spillFrom.col)) return null;
    return { value: cell.value };
  }
  return cell.formula === undefined
    ? { value: cell.value }
    : { value: cell.value, formula: cell.formula };
}

/** Takes a copy of one range of a sheet. */
export function copyRange(workbook: Workbook, sheet: Sheet, range: RangeRef): Snapshot {
  const list = styleList();
  const table = workbook.styles;
  const cells = new Map<number, Map<number, ClipCell>>();
  forEachCellIn(sheet, range, (cell, row, col) => {
    const copied = copiedCell(range, cell);
    const style = cell.style === undefined ? undefined : list.add(getStyle(table, cell.style));
    if (!copied && style === undefined) return;
    const r = row - range.top;
    let line = cells.get(r);
    if (!line) cells.set(r, (line = new Map<number, ClipCell>()));
    line.set(col - range.left, {
      row,
      col,
      value: copied?.value ?? null,
      ...(copied?.formula !== undefined && { formula: copied.formula }),
      style:
        style ??
        list.add(
          getStyle(table, sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? undefined),
        ),
    });
  });
  const lines = (
    map: Map<number, number>,
    start: number,
    end: number,
    mapValue: (value: number) => number,
  ) => {
    const result = new Map<number, number>();
    for (const [index, value] of map)
      if (index >= start && index <= end) result.set(index - start, mapValue(value));
    return result;
  };
  const style = (id: number) => list.add(getStyle(table, id));
  const merges = sheet.merges
    .filter(
      (merge) =>
        merge.top >= range.top &&
        merge.bottom <= range.bottom &&
        merge.left >= range.left &&
        merge.right <= range.right,
    )
    .map((merge) => ({
      top: merge.top - range.top,
      left: merge.left - range.left,
      bottom: merge.bottom - range.top,
      right: merge.right - range.left,
    }));
  return {
    rows: range.bottom - range.top + 1,
    cols: range.right - range.left + 1,
    sheetName: sheet.name,
    top: range.top,
    left: range.left,
    cells,
    styles: list.styles,
    rowStyles: lines(sheet.rowStyles, range.top, range.bottom, style),
    colStyles: lines(sheet.colStyles, range.left, range.right, style),
    merges,
    colWidths: lines(sheet.colWidths, range.left, range.right, (px) => px),
    rowHeights: lines(sheet.rowHeights, range.top, range.bottom, (px) => px),
    wholeCols: isWholeColumns(range),
    wholeRows: isWholeRows(range),
    extras: {},
  };
}

/** What Excel says when ranges can't be copied together. */
export const MULTIPLE_SELECTIONS = "This action won't work on multiple selections.";

/**
 * Takes a copy of the selection's ranges. Several ranges copy together,
 * as Excel does, only when they share their rows (pasting side by side)
 * or their columns (pasting one above the other); otherwise this returns
 * Excel's refusal.
 */
export function copyRanges(
  workbook: Workbook,
  sheet: Sheet,
  ranges: readonly RangeRef[],
): Snapshot | string {
  const [first] = ranges;
  if (!first) return MULTIPLE_SELECTIONS;
  if (ranges.length === 1) return copyRange(workbook, sheet, first);
  const sameRows = ranges.every(
    (range) => range.top === first.top && range.bottom === first.bottom,
  );
  const sameCols = ranges.every(
    (range) => range.left === first.left && range.right === first.right,
  );
  if (!sameRows && !sameCols) return MULTIPLE_SELECTIONS;
  const sorted = [...ranges].sort((a, b) => (sameRows ? a.left - b.left : a.top - b.top));
  const overlaps = sorted.some((range, i) => {
    const before = i > 0 ? sorted[i - 1] : undefined;
    return (
      before !== undefined && (sameRows ? range.left <= before.right : range.top <= before.bottom)
    );
  });
  if (overlaps) return MULTIPLE_SELECTIONS;
  const parts = sorted.map((range) => copyRange(workbook, sheet, range));
  return joinSnapshots(parts, sameRows ? 'across' : 'down');
}

/** Snapshots put side by side (`across`) or one above another (`down`), as one. */
function joinSnapshots(parts: Snapshot[], way: 'across' | 'down'): Snapshot {
  const [head] = parts as [Snapshot, ...Snapshot[]];
  const list = styleList();
  const result: Snapshot = {
    ...head,
    rows: way === 'down' ? 0 : head.rows,
    cols: way === 'across' ? 0 : head.cols,
    cells: new Map(),
    rowStyles: new Map(),
    colStyles: new Map(),
    merges: [],
    colWidths: new Map(),
    rowHeights: new Map(),
    styles: list.styles,
  };
  for (const part of parts) {
    const dRow = way === 'down' ? result.rows : 0;
    const dCol = way === 'across' ? result.cols : 0;
    const style = (id: number) => list.add(part.styles[id] ?? (part.styles[0] as CellStyle));
    for (const [r, line] of part.cells)
      for (const [c, cell] of line)
        putClip(result, r + dRow, c + dCol, { ...cell, style: style(cell.style) });
    for (const [r, id] of part.rowStyles)
      if (way === 'down' || dCol === 0) result.rowStyles.set(r + dRow, style(id));
    for (const [c, id] of part.colStyles)
      if (way === 'across' || dRow === 0) result.colStyles.set(c + dCol, style(id));
    for (const [c, px] of part.colWidths) result.colWidths.set(c + dCol, px);
    for (const [r, px] of part.rowHeights) result.rowHeights.set(r + dRow, px);
    for (const merge of part.merges)
      result.merges.push({
        top: merge.top + dRow,
        bottom: merge.bottom + dRow,
        left: merge.left + dCol,
        right: merge.right + dCol,
      });
    if (way === 'down') result.rows += part.rows;
    else result.cols += part.cols;
  }
  result.wholeCols = way === 'across' && head.wholeCols;
  result.wholeRows = way === 'down' && head.wholeRows;
  return result;
}

/** Puts a cell in a snapshot. */
export function putClip(snapshot: Snapshot, r: number, c: number, cell: ClipCell): void {
  let line = snapshot.cells.get(r);
  if (!line) snapshot.cells.set(r, (line = new Map<number, ClipCell>()));
  line.set(c, cell);
}

export function clipAt(snapshot: Snapshot, r: number, c: number): ClipCell | undefined {
  return snapshot.cells.get(r)?.get(c);
}

/** The style index a snapshot's cell draws with, stored or taken from its row or column. */
export function clipStyleAt(snapshot: Snapshot, r: number, c: number): number {
  return (
    clipAt(snapshot, r, c)?.style ?? snapshot.rowStyles.get(r) ?? snapshot.colStyles.get(c) ?? 0
  );
}

/** Whether a copied cell holds something to paste: a value or a formula. */
export function clipHasContent(cell: ClipCell | undefined): boolean {
  return (
    cell !== undefined &&
    (cell.formula !== undefined ||
      (cell.text ?? '') !== '' ||
      (cell.value !== null && cell.value !== ''))
  );
}

/** A snapshot turned on its side, rows becoming columns, as Paste Transpose pastes it. */
export function transposeSnapshot(snapshot: Snapshot): Snapshot {
  const cells = new Map<number, Map<number, ClipCell>>();
  const result: Snapshot = {
    ...snapshot,
    rows: snapshot.cols,
    cols: snapshot.rows,
    cells,
    rowStyles: snapshot.colStyles,
    colStyles: snapshot.rowStyles,
    merges: snapshot.merges.map((merge) => ({
      top: merge.left,
      left: merge.top,
      bottom: merge.right,
      right: merge.bottom,
    })),
    colWidths: new Map(),
    rowHeights: new Map(),
    wholeCols: snapshot.wholeRows,
    wholeRows: snapshot.wholeCols,
  };
  for (const [r, line] of snapshot.cells)
    for (const [c, cell] of line) {
      const to = { row: snapshot.top + c, col: snapshot.left + r };
      putClip(result, c, r, {
        ...cell,
        ...to,
        ...(cell.formula !== undefined && { formula: transposeFormula(cell.formula, cell, to) }),
      });
    }
  return result;
}
