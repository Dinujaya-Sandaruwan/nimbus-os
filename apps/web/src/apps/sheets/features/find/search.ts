import { formatValue } from '../../shared/format/numberFormat';
import { rangeContains, type RangeRef } from '../../shared/model/address';
import { getCell, rowCells, rowsIn } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import type { Workbook } from '../../shared/model/workbook';
import { editText } from '../../shared/store/editing';

/** Find and Replace's options. */
export interface FindOptions {
  what: string;
  within: 'sheet' | 'workbook';
  /** By Rows reads across each row in turn; By Columns down each column. */
  by: 'rows' | 'cols';
  /** Formulas looks at what was typed (formulas as written), Values at what cells show. */
  lookIn: 'formulas' | 'values';
  matchCase: boolean;
  /** Match entire cell contents: the whole text must match, not just part of it. */
  entireCell: boolean;
}

export const DEFAULT_FIND: FindOptions = {
  what: '',
  within: 'sheet',
  by: 'rows',
  lookIn: 'formulas',
  matchCase: false,
  entireCell: false,
};

/** A cell found. */
export interface Found {
  sheetId: number;
  row: number;
  col: number;
}

/**
 * Excel's wildcards as a regular expression's source: `*` any run of
 * characters, `?` any one, and `~` taking the next one literally (`~*`,
 * `~?`, `~~`).
 */
export function wildcardSource(pattern: string): string {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i] ?? '';
    const next = pattern[i + 1];
    if (char === '~' && (next === '*' || next === '?' || next === '~')) {
      source += `\\${next}`;
      i++;
    } else if (char === '*') source += '[\\s\\S]*';
    else if (char === '?') source += '[\\s\\S]';
    else source += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return source;
}

/** The matcher for the options, global when it's to replace every match in a cell. */
export function matcher(options: FindOptions, global = false): RegExp {
  const source = wildcardSource(options.what);
  const flags = `${options.matchCase ? '' : 'i'}${global ? 'g' : ''}`;
  return new RegExp(options.entireCell ? `^(?:${source})$` : source, flags);
}

/** The text of a cell that Find looks at, or undefined for an empty one. */
export function searchedText(
  workbook: Workbook,
  sheet: Sheet,
  row: number,
  col: number,
  lookIn: FindOptions['lookIn'],
): string | undefined {
  const cell = getCell(sheet, row, col);
  if (!cell) return undefined;
  if (lookIn === 'formulas') {
    if (cell.spillFrom) return undefined;
    const text = editText(sheet, workbook.styles, row, col, workbook.date1904);
    return text === '' ? undefined : text;
  }
  if (cell.value === null) return undefined;
  const style = getStyle(workbook.styles, styleIdAt(sheet, row, col));
  return formatValue(cell.value, style.numFmt, {
    dateSystem: workbook.date1904 ? 1904 : 1900,
  }).text;
}

/** A sheet's stored cells in the order Find reads them, restricted to `within` when given. */
function cellsInOrder(
  sheet: Sheet,
  by: FindOptions['by'],
  within?: readonly RangeRef[],
): [row: number, col: number][] {
  const cells: [number, number][] = [];
  for (const row of rowsIn(sheet))
    for (const [col] of rowCells(sheet, row))
      if (!within || within.some((range) => rangeContains(range, row, col))) cells.push([row, col]);
  if (by === 'cols') cells.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return cells;
}

/** The sheets searched, the active one first and then on round the workbook. */
function sheetsSearched(workbook: Workbook, sheetId: number, options: FindOptions): Sheet[] {
  const visible = workbook.sheets.filter(
    (sheet) => sheet.visibility === 'visible' || sheet.id === sheetId,
  );
  if (options.within === 'sheet') return visible.filter((sheet) => sheet.id === sheetId);
  const at = Math.max(
    0,
    visible.findIndex((sheet) => sheet.id === sheetId),
  );
  return [...visible.slice(at), ...visible.slice(0, at)];
}

/**
 * Every cell matching, in the order Find Next visits them: the active
 * sheet first, then the others. With `selection` (more than one cell
 * selected), only cells in it, as Excel searches a selection.
 */
export function findAll(
  workbook: Workbook,
  sheetId: number,
  options: FindOptions,
  selection?: readonly RangeRef[],
): Found[] {
  if (!options.what) return [];
  const pattern = matcher(options);
  const found: Found[] = [];
  // A selection keeps the search to it, on the active sheet only.
  const sheets = sheetsSearched(
    workbook,
    sheetId,
    selection ? { ...options, within: 'sheet' } : options,
  );
  for (const sheet of sheets) {
    for (const [row, col] of cellsInOrder(sheet, options.by, selection)) {
      const text = searchedText(workbook, sheet, row, col, options.lookIn);
      if (text !== undefined && pattern.test(text)) found.push({ sheetId: sheet.id, row, col });
    }
  }
  return found;
}
/**
 * The match after (or with `back`, before) the active cell, going on round
 * the other sheets and back to the start; undefined when nothing matches.
 * `found` is in findAll's order, the active sheet first.
 */
export function nextMatch(
  found: readonly Found[],
  from: Found,
  by: FindOptions['by'],
  back = false,
): Found | undefined {
  const [fromMajor, fromMinor] = by === 'rows' ? [from.row, from.col] : [from.col, from.row];
  const order = (cell: Found) => {
    const [major, minor] = by === 'rows' ? [cell.row, cell.col] : [cell.col, cell.row];
    return major - fromMajor || minor - fromMinor;
  };
  const here = (cell: Found) => cell.sheetId === from.sheetId;
  if (back) return found.findLast((cell) => here(cell) && order(cell) < 0) ?? found.at(-1);
  return (
    found.find((cell) => here(cell) && order(cell) > 0) ??
    found.find((cell) => !here(cell)) ??
    found[0]
  );
}

/**
 * A cell's typed text with the matches replaced, or undefined when
 * nothing in it matches. Replace always looks in formulas.
 */
export function replacedText(text: string, options: FindOptions, by: string): string | undefined {
  if (!options.what || !matcher(options).test(text)) return undefined;
  // `*` also matches the empty end of the text: leave that be, as Excel does.
  return text.replace(matcher(options, true), (match) => (match === '' ? '' : by));
}
