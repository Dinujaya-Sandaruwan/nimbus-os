import { DAY_NAMES, MONTH_NAMES } from '../../shared/format/dates';

/**
 * The lists AutoFill steps through as Excel's built-in custom lists do:
 * day and month names, short and long. Matching ignores case; the case
 * typed is kept.
 */
export const FILL_LISTS: readonly (readonly string[])[] = [
  DAY_NAMES.map((day) => day.slice(0, 3)),
  DAY_NAMES,
  MONTH_NAMES.map((month) => month.slice(0, 3)),
  MONTH_NAMES,
];

/** Which list a text is on and where, or undefined. */
export function findInLists(text: string): { list: number; index: number } | undefined {
  const lower = text.trim().toLowerCase();
  for (let list = 0; list < FILL_LISTS.length; list++) {
    const index = FILL_LISTS[list]?.findIndex((item) => item.toLowerCase() === lower) ?? -1;
    if (index >= 0) return { list, index };
  }
  return undefined;
}

/** `item` in the case `like` was typed in: all capitals, all small, or as listed. */
export function inCaseOf(item: string, like: string): string {
  if (like.length > 1 && like === like.toUpperCase()) return item.toUpperCase();
  if (like === like.toLowerCase()) return item.toLowerCase();
  return item;
}
