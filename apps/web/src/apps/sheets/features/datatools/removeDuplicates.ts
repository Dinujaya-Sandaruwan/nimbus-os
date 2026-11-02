import { translateFormula } from '../../shared/engine/translate';
import { columnName, type RangeRef } from '../../shared/model/address';
import { getCell, hasContent, type Cell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle } from '../../shared/model/styles';
import type { Workbook } from '../../shared/model/workbook';

import { displayText, type CellWrite } from './cells';

/** What Data > Remove Duplicates did, for the message Excel shows after. */
export interface RemoveDuplicatesResult {
  /** The kept rows that moved up, cell by cell, with their styles. */
  writes: CellWrite[];
  /** The rows left empty at the bottom of the range; clear their contents and formats. */
  clears: RangeRef[];
  duplicates: number;
  unique: number;
  message: string;
}

export interface RemoveDuplicatesOptions {
  /** "My data has headers": the first row is kept out of the comparison. */
  headers: boolean;
  /** The sheet columns compared, inside the range. */
  columns: readonly number[];
}

/** Excel's message after Remove Duplicates; it doesn't make the counts singular. */
export function removeDuplicatesMessage(duplicates: number, unique: number): string {
  return duplicates === 0
    ? 'No duplicate values found.'
    : `${String(duplicates)} duplicate values found and removed; ${String(unique)} unique values remain.`;
}

/** The style traits that mark a heading row when Excel guesses one. */
function look(workbook: Workbook, cell: Cell | undefined): string {
  const style = getStyle(workbook.styles, cell?.style);
  return JSON.stringify([
    style.bold,
    style.italic,
    style.underline,
    style.fontColor,
    style.fill,
    style.fontName,
    style.fontSize,
    style.borderBottom,
  ]);
}

/**
 * Whether the first row of `range` looks like headings, as Excel guesses
 * for "My data has headers": some column's first cell is text over a
 * number, date or logical, or styled differently from the cell below.
 */
export function guessHeaders(workbook: Workbook, sheet: Sheet, range: RangeRef): boolean {
  if (range.bottom <= range.top) return false;
  for (let col = range.left; col <= range.right; col++) {
    const first = getCell(sheet, range.top, col);
    const second = getCell(sheet, range.top + 1, col);
    if (typeof first?.value !== 'string' || first.value === '') continue;
    if (hasContent(second) && typeof second?.value !== 'string') return true;
    if (look(workbook, first) !== look(workbook, second)) return true;
  }
  return false;
}

/**
 * The names the column checklist shows: the heading's text when the data
 * has headers, else "Column A", "Column B" and so on.
 */
export function columnLabels(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  headers: boolean,
): string[] {
  const labels: string[] = [];
  for (let col = range.left; col <= range.right; col++) {
    const text = headers ? displayText(workbook, sheet, range.top, col) : '';
    labels.push(text === '' ? `Column ${columnName(col)}` : text);
  }
  return labels;
}

/** A cell as it reads moved `dRow` rows: formulas shift their relative references. */
function moved(cell: Cell | undefined, row: number, col: number, dRow: number): CellWrite {
  const style = cell?.style ?? 0;
  if (cell?.formula !== undefined)
    return { row, col, input: { formula: translateFormula(`=${cell.formula}`, dRow, 0) }, style };
  // A spilled value belongs to its formula, which moves (or not) on its own.
  return { row, col, input: cell && !cell.spillFrom ? cell.value : null, style };
}

/**
 * Data > Remove Duplicates on `range`: rows whose chosen columns show the
 * same text, ignoring case, as an earlier row are removed and the rows
 * below them move up inside the range; cells outside it don't move. Excel
 * compares what the cells display, so 1 and 1.0 match while a date shown
 * two ways doesn't.
 */
export function removeDuplicates(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  options: RemoveDuplicatesOptions,
): RemoveDuplicatesResult {
  const first = range.top + (options.headers ? 1 : 0);
  const columns = options.columns.filter((col) => col >= range.left && col <= range.right);
  const seen = new Set<string>();
  const kept: number[] = [];
  for (let row = first; row <= range.bottom; row++) {
    const key = columns
      .map((col) => displayText(workbook, sheet, row, col).toLowerCase())
      .join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
  }
  const unique = kept.length;
  const duplicates = range.bottom - first + 1 - unique;
  const writes: CellWrite[] = [];
  kept.forEach((from, index) => {
    const to = first + index;
    if (from === to) return;
    for (let col = range.left; col <= range.right; col++) {
      const source = getCell(sheet, from, col);
      if (!source && !getCell(sheet, to, col)) continue;
      writes.push(moved(source, to, col, to - from));
    }
  });
  const clears =
    duplicates > 0
      ? [
          {
            top: range.bottom - duplicates + 1,
            left: range.left,
            bottom: range.bottom,
            right: range.right,
          },
        ]
      : [];
  return {
    writes,
    clears,
    duplicates,
    unique,
    message: removeDuplicatesMessage(duplicates, unique),
  };
}
