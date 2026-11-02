import { rangeSize, rangeWithin, type RangeRef } from './address';
import { forEachCellIn } from './cells';
import { rangesContain } from './rangeList';
import type { Sheet } from './sheet';
import { styleIdAt } from './styleAt';
import { getStyle, type StyleTable } from './styles';
import type { Workbook } from './workbook';

/**
 * Review > Protect Sheet, Allow Edit Ranges and Protect Workbook, kept as
 * `.xlsx` keeps them: which actions a protected sheet still allows, the
 * ranges people may edit on it, whether the workbook's structure and
 * windows are locked, and each password's hash (never the password).
 *
 * Whether a cell can change: a protected sheet refuses changes to its
 * locked cells (Format Cells > Protection > Locked, on by default), except
 * those inside an Allow Edit Range, which take its password first if it
 * has one. Hidden cells (Format Cells > Protection > Hidden) keep their
 * formulas out of the formula bar.
 */

/** A password as Excel stores it: the old 16-bit hash, or a salted, spun digest. */
export type PasswordHash =
  | { legacy: string }
  | {
      /** As `.xlsx` names it: `SHA-512`, `SHA-256`, ... */
      algorithm: string;
      /** Base64. */
      hash: string;
      /** Base64. */
      salt: string;
      spinCount: number;
    };

/** Protect Sheet's "Allow all users of this worksheet to:" list. */
export interface SheetPermissions {
  selectLockedCells: boolean;
  selectUnlockedCells: boolean;
  formatCells: boolean;
  formatColumns: boolean;
  formatRows: boolean;
  insertColumns: boolean;
  insertRows: boolean;
  insertHyperlinks: boolean;
  deleteColumns: boolean;
  deleteRows: boolean;
  sort: boolean;
  autoFilter: boolean;
  pivotTables: boolean;
  /** Edit objects. */
  objects: boolean;
  /** Edit scenarios. */
  scenarios: boolean;
}

/** What Protect Sheet allows unless told otherwise: selecting cells, nothing more. */
export const DEFAULT_PERMISSIONS: Readonly<SheetPermissions> = Object.freeze({
  selectLockedCells: true,
  selectUnlockedCells: true,
  formatCells: false,
  formatColumns: false,
  formatRows: false,
  insertColumns: false,
  insertRows: false,
  insertHyperlinks: false,
  deleteColumns: false,
  deleteRows: false,
  sort: false,
  autoFilter: false,
  pivotTables: false,
  objects: false,
  scenarios: false,
});

/** A protected sheet: locked cells can't change, nor can anything `allow` leaves out. */
export interface SheetProtection {
  password?: PasswordHash;
  allow: SheetPermissions;
}

/**
 * Review > Allow Edit Ranges: cells anyone may change on the protected
 * sheet, locked or not, after typing the range's password if it has one.
 */
export interface ProtectedRange {
  /** Its Title, as `Range1`. */
  name: string;
  ranges: RangeRef[];
  password?: PasswordHash;
}

/** Protect Workbook: no adding, moving, renaming or deleting sheets (structure), and fixed windows. */
export interface WorkbookProtection {
  structure: boolean;
  windows: boolean;
  password?: PasswordHash;
}

/** Whether a sheet is protected and doesn't allow `action`. */
export function sheetForbids(sheet: Sheet, action: keyof SheetPermissions): boolean {
  return sheet.protection !== undefined && !sheet.protection.allow[action];
}

/** Whether Protect Workbook keeps sheets from being added, deleted, renamed, moved or hidden. */
export function structureLocked(workbook: Workbook): boolean {
  return workbook.protection?.structure === true;
}

// Allow Edit Ranges whose password was typed, which stay open until the
// workbook closes, as in Excel. Keyed by the range itself, which copies of
// the sheet (for undo) share.
const opened = new WeakSet<ProtectedRange>();

/** Remembers that a range's password was typed, so its cells can change from now on. */
export function openRange(range: ProtectedRange): void {
  opened.add(range);
}

/** Why a cell can't change: it's locked, or it's in an Allow Edit Range still to be unlocked. */
export type CellLock = { kind: 'locked' } | { kind: 'range'; range: ProtectedRange };

const LOCKED: CellLock = Object.freeze({ kind: 'locked' });

/** What an Allow Edit Range covering a locked cell says: editable, or its password first. */
function rangeLock(sheet: Sheet, row: number, col: number): CellLock | null | undefined {
  let found: CellLock | undefined;
  for (const range of sheet.protectedRanges ?? []) {
    if (!rangesContain(range.ranges, row, col)) continue;
    if (!range.password || opened.has(range)) return null;
    found ??= { kind: 'range', range };
  }
  return found;
}

/** Why the cell at `row`, `col` can't change, or null when it can. */
export function cellLock(
  sheet: Sheet,
  styles: StyleTable,
  row: number,
  col: number,
): CellLock | null {
  if (!sheet.protection) return null;
  if (!getStyle(styles, styleIdAt(sheet, row, col)).locked) return null;
  const range = rangeLock(sheet, row, col);
  return range === undefined ? LOCKED : range;
}

/** Ranges looked at cell by cell; bigger ones (whole columns) by their columns and stored cells. */
const CELL_BY_CELL = 100_000;

/** Why some cell of `ranges` can't change, or null when all of them can. */
export function lockIn(
  sheet: Sheet,
  styles: StyleTable,
  ranges: readonly RangeRef[],
): CellLock | null {
  if (!sheet.protection) return null;
  for (const range of ranges) {
    if (rangeSize(range) <= CELL_BY_CELL) {
      for (let row = range.top; row <= range.bottom; row++)
        for (let col = range.left; col <= range.right; col++) {
          const lock = cellLock(sheet, styles, row, col);
          if (lock) return lock;
        }
      continue;
    }
    // A range wider than any one Allow Edit Range can only be inside one whole.
    const covering = sheet.protectedRanges?.find((each) =>
      each.ranges.some((part) => rangeWithin(range, part)),
    );
    if (covering && (!covering.password || opened.has(covering))) continue;
    let lock = null as CellLock | null;
    forEachCellIn(sheet, range, (_cell, row, col) => {
      lock = cellLock(sheet, styles, row, col);
      return lock === null;
    });
    if (lock) return lock;
    // Its empty cells take their row's style, else their column's, else Normal, which is locked.
    const blank = covering ? { kind: 'range' as const, range: covering } : LOCKED;
    for (const [row, id] of sheet.rowStyles)
      if (row >= range.top && row <= range.bottom && getStyle(styles, id).locked) return blank;
    for (let col = range.left; col <= range.right; col++)
      if (getStyle(styles, sheet.colStyles.get(col)).locked) return blank;
  }
  return null;
}

/** Whether the formula bar keeps a cell's formula to itself: Hidden, on a protected sheet. */
export function formulaHidden(sheet: Sheet, styles: StyleTable, row: number, col: number): boolean {
  return sheet.protection !== undefined && getStyle(styles, styleIdAt(sheet, row, col)).hidden;
}

/**
 * Whether a protected sheet lets `ranges` be selected: with Select locked
 * cells off only cells that can change (unlocked, or in an Allow Edit
 * Range, which asks its password when typed in), and with Select unlocked
 * cells off too, none at all.
 */
export function canSelect(sheet: Sheet, styles: StyleTable, ranges: readonly RangeRef[]): boolean {
  const allow = sheet.protection?.allow;
  if (!allow || allow.selectLockedCells) return true;
  if (!allow.selectUnlockedCells) return false;
  const lock = lockIn(sheet, styles, ranges);
  return lock === null || lock.kind === 'range';
}
