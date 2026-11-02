import { rowCells, rowsIn } from '../../shared/model/cells';
import type { RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';

/**
 * Custom lists: orders other than A to Z that Sort's Order > Custom List
 * (and AutoFill) know, such as days of the week. Excel ships four that
 * can't be edited or deleted; people add their own.
 */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Excel's built-in lists, in the order the Custom Lists dialog shows them. */
export const BUILTIN_LISTS: readonly (readonly string[])[] = [
  DAYS.map((day) => day.slice(0, 3)),
  DAYS,
  MONTHS.map((month) => month.slice(0, 3)),
  MONTHS,
];

/** Whether `list` is one of Excel's built-in lists, which can't be edited or deleted. */
export function isBuiltinList(list: readonly string[]): boolean {
  return BUILTIN_LISTS.some(
    (builtin) =>
      builtin.length === list.length &&
      builtin.every((entry, i) => entry.toUpperCase() === list[i]?.toUpperCase()),
  );
}

/**
 * The entries typed into the Custom Lists dialog's List entries box: one
 * per line or separated by commas, trimmed, blanks dropped.
 */
export function parseListEntries(text: string): string[] {
  return text
    .split(/[\n\r,]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** A list as the List entries box and a sort condition's `customList` attribute show it. */
export function listLabel(list: readonly string[]): string {
  return list.join(', ');
}

/**
 * Import list from cells: the text of the non-blank cells in `range`, row
 * by row, as the Custom Lists dialog's Import button reads them. Numbers
 * and logicals come in as their text; errors are skipped.
 */
export function listFromRange(sheet: Sheet, range: RangeRef): string[] {
  const entries: string[] = [];
  for (const row of rowsIn(sheet, range.top, range.bottom))
    for (const [col, cell] of rowCells(sheet, row)) {
      const value = cell.value;
      if (col < range.left || col > range.right || value === null || typeof value === 'object')
        continue;
      const text = typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value).trim();
      if (text) entries.push(text);
    }
  return entries;
}
