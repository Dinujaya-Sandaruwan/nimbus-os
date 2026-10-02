import {
  MAX_COLS,
  MAX_ROWS,
  rangeToA1,
  sheetPrefix,
  type RangeRef,
} from '../../shared/model/address';
import { getCell, hasContent } from '../../shared/model/cells';
import type { PivotCache, PivotCacheField, PivotSource } from '../../shared/model/pivot';
import { getStyle } from '../../shared/model/styles';
import { isCellError, type CellValue } from '../../shared/model/values';
import type { Sheet } from '../../shared/model/sheet';
import { sheetByName, type Workbook } from '../../shared/model/workbook';

/** A range a PivotTable can be built from, found from a table's name. */
export interface ResolvedSource {
  sheetId: number;
  range: RangeRef;
}

/** Finds the sheet and range a table (Insert > Table) covers, header row included. */
export type TableResolver = (name: string) => ResolvedSource | undefined;

/** Why a cache couldn't be built, in Excel's words. */
export class PivotSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PivotSourceError';
  }
}

export const INVALID_FIELD_NAME =
  'The PivotTable field name is not valid. To create a PivotTable report, you must use data that is organized as a list with labeled columns. If you are changing the name of a PivotTable field, you must type a new name for the field.';
export const INVALID_REFERENCE = 'Reference isn’t valid.';

/** A header cell as a field name: text as it is, numbers and the rest as they show. */
function headerText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (isCellError(value)) return value.error;
  return String(value);
}

/**
 * Field names from a header row, made unique as Excel does: a name used
 * again gets 2, 3, ... after it ("Sales", "Sales2"), ignoring case.
 */
export function fieldNames(header: readonly CellValue[]): string[] {
  const taken = new Set<string>();
  return header.map((value) => {
    const name = headerText(value).trim() === '' ? '' : headerText(value);
    let unique = name;
    for (let n = 2; taken.has(unique.toUpperCase()); n++) unique = `${name}${String(n)}`;
    taken.add(unique.toUpperCase());
    return unique;
  });
}

/**
 * A cache from a source's values, its header row first: a field per
 * column, a record per row below. `numFmts` gives each column's number
 * format, which its items show in (dates as dates). Throws Excel's
 * message when a column has no name.
 */
export function buildCache(
  id: number,
  source: PivotSource,
  values: readonly (readonly CellValue[])[],
  numFmts: readonly (string | undefined)[] = [],
): PivotCache {
  const [header] = values;
  if (!header?.length) throw new PivotSourceError(INVALID_REFERENCE);
  const names = fieldNames(header);
  if (names.some((name) => name === '')) throw new PivotSourceError(INVALID_FIELD_NAME);
  const fields: PivotCacheField[] = names.map((name, col) => {
    const numFmt = numFmts[col];
    return numFmt && numFmt !== 'General' ? { name, numFmt } : { name };
  });
  const records = values.slice(1).map((row) => names.map((_, col) => row[col] ?? null));
  return { id, source, fields, records, refreshOnLoad: false };
}

/** The sheet and range a source names, or undefined when it no longer exists. */
export function resolveSource(
  workbook: Workbook,
  source: PivotSource,
  resolveTable?: TableResolver,
): ResolvedSource | undefined {
  if (source.type === 'table') return resolveTable?.(source.name);
  const sheet = sheetByName(workbook, source.sheet);
  return sheet && { sheetId: sheet.id, range: source.range };
}

/**
 * The values and number formats of a source on its sheet, header row
 * first. A whole-column range stops at the last row holding anything, as
 * Excel reads `A:D`.
 */
export function readSource(
  workbook: Workbook,
  resolved: ResolvedSource,
): { values: CellValue[][]; numFmts: (string | undefined)[] } {
  const sheet = workbook.sheets.find((entry) => entry.id === resolved.sheetId);
  if (!sheet) throw new PivotSourceError(INVALID_REFERENCE);
  const { top, left, right } = resolved.range;
  let bottom = top;
  for (const [row, cols] of sheet.cells) {
    if (row <= bottom || row > resolved.range.bottom) continue;
    for (const [col, cell] of cols)
      if (col >= left && col <= right && cell.value !== null) {
        bottom = row;
        break;
      }
  }
  const values: CellValue[][] = [];
  for (let row = top; row <= bottom; row++) {
    const line: CellValue[] = [];
    for (let col = left; col <= right; col++) line.push(getCell(sheet, row, col)?.value ?? null);
    values.push(line);
  }
  // A column's format is its first record's, as Excel's field takes it.
  const numFmts: (string | undefined)[] = [];
  for (let col = left; col <= right; col++) {
    const cell = getCell(sheet, top + 1, col);
    const style = cell?.style ?? sheet.rowStyles.get(top + 1) ?? sheet.colStyles.get(col);
    numFmts.push(getStyle(workbook.styles, style).numFmt);
  }
  return { values, numFmts };
}

/** Builds a cache from the workbook's cells: Insert > PivotTable, and Refresh. */
export function cacheFromWorkbook(
  workbook: Workbook,
  id: number,
  source: PivotSource,
  resolveTable?: TableResolver,
): PivotCache {
  const resolved = resolveSource(workbook, source, resolveTable);
  if (!resolved) throw new PivotSourceError(INVALID_REFERENCE);
  const { values, numFmts } = readSource(workbook, resolved);
  return buildCache(id, source, values, numFmts);
}

/** The next free cache id. */
export function nextCacheId(workbook: Workbook): number {
  return Math.max(0, ...(workbook.pivotCaches ?? []).map((cache) => cache.id)) + 1;
}

/** The next free name, as "PivotTable1", among every sheet's PivotTables. */
export function nextPivotName(workbook: Workbook): string {
  const taken = new Set(
    workbook.sheets.flatMap((sheet) => (sheet.pivotTables ?? []).map((t) => t.name.toUpperCase())),
  );
  for (let n = 1; ; n++) if (!taken.has(`PIVOTTABLE${String(n)}`)) return `PivotTable${String(n)}`;
}

/** A source as the Create PivotTable dialog shows it: `Sheet1!$A$1:$D$20`, or a table's name. */
export function sourceText(source: PivotSource): string {
  if (source.type === 'table') return source.name;
  return sheetPrefix(source.sheet) + rangeToA1(source.range, true);
}

/**
 * The current region around a cell, as Insert > PivotTable proposes it:
 * the block of filled cells reached through filled neighbours, diagonals
 * included. Undefined when the cell and its neighbours are all empty.
 */
export function currentRegion(sheet: Sheet, row: number, col: number): RangeRef | undefined {
  const filled = (r: number, c: number) => hasContent(getCell(sheet, r, c));
  const region = { top: row, left: col, bottom: row, right: col };
  const anyIn = (top: number, left: number, bottom: number, right: number) => {
    top = Math.max(0, top);
    left = Math.max(0, left);
    bottom = Math.min(MAX_ROWS - 1, bottom);
    right = Math.min(MAX_COLS - 1, right);
    for (const [r, cols] of sheet.cells) {
      if (r < top || r > bottom) continue;
      for (const [c, cell] of cols) if (c >= left && c <= right && hasContent(cell)) return true;
    }
    return false;
  };
  const grow = (): boolean => {
    const { top, left, bottom, right } = region;
    if (top > 0 && anyIn(top - 1, left - 1, top - 1, right + 1)) region.top--;
    else if (bottom < MAX_ROWS - 1 && anyIn(bottom + 1, left - 1, bottom + 1, right + 1))
      region.bottom++;
    else if (left > 0 && anyIn(top - 1, left - 1, bottom + 1, left - 1)) region.left--;
    else if (right < MAX_COLS - 1 && anyIn(top - 1, right + 1, bottom + 1, right + 1))
      region.right++;
    else return false;
    return true;
  };
  for (let more = true; more;) more = grow();
  const single =
    region.top === row && region.bottom === row && region.left === col && region.right === col;
  return single && !filled(row, col) ? undefined : region;
}
