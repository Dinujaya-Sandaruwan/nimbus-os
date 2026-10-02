import type { CellValue } from '../../shared/model/values';

/**
 * The order Excel's Sort puts values in. Ascending: numbers (dates and
 * times among them) smallest first, then text A to Z, then FALSE, TRUE,
 * then errors, which tie. Descending reverses all that. Blank cells go
 * last either way (see valueComparer).
 */

/** Excel's order of characters before letters; `'` and `-` are left out (see compareText). */
const SYMBOLS = ' !"#$%&()*,./:;?@[\\]^_`{|}~+<=>';

const IGNORED = new Set(["'", '-', '­']);

interface CharKey {
  /** Where the character sorts, accents and case aside. */
  primary: number;
  /** The accent on it, 0 for none. */
  accent: number;
  /** 1 for a capital, which sorts after its small letter when case counts. */
  upper: number;
}

const keyCache = new Map<string, CharKey[]>();

function charKey(ch: string): CharKey {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 48 && code <= 57) return { primary: code - 48, accent: 0, upper: 0 };
  const symbol = SYMBOLS.indexOf(ch);
  if (symbol >= 0) return { primary: 10 + symbol, accent: 0, upper: 0 };
  const lower = ch.toLowerCase();
  const upper = lower !== ch ? 1 : 0;
  const [base = lower, ...marks] = lower.normalize('NFD');
  const baseCode = base.codePointAt(0) ?? 0;
  const accent = marks.length ? (marks[0]?.codePointAt(0) ?? 0) : 0;
  if (baseCode >= 97 && baseCode <= 122) return { primary: 100 + baseCode - 97, accent, upper };
  // Other symbols come after Excel's list and before letters; other scripts' letters after Z.
  if (!/\p{L}/u.test(base)) return { primary: 50 + baseCode / 0x110000, accent, upper };
  return { primary: 200 + baseCode, accent, upper };
}

function textKeys(text: string): CharKey[] {
  let keys = keyCache.get(text);
  if (!keys) {
    keys = [];
    for (const ch of text) if (!IGNORED.has(ch)) keys.push(charKey(ch));
    if (keyCache.size > 50_000) keyCache.clear();
    keyCache.set(text, keys);
  }
  return keys;
}

function ignoredCount(text: string): number {
  let count = 0;
  for (const ch of text) if (IGNORED.has(ch)) count++;
  return count;
}

/**
 * Compares text as Excel sorts it: character by character, digits, then
 * spaces and symbols, then letters, ignoring case unless `caseSensitive`
 * (then a small letter comes before its capital), with accented letters
 * after their plain ones. Apostrophes and hyphens are ignored, except
 * that text differing only by them sorts the text with them last.
 */
export function compareText(a: string, b: string, caseSensitive = false): number {
  if (a === b) return 0;
  const ka = textKeys(a);
  const kb = textKeys(b);
  const length = Math.min(ka.length, kb.length);
  for (let i = 0; i < length; i++) {
    const diff = (ka[i]?.primary ?? 0) - (kb[i]?.primary ?? 0);
    if (diff) return Math.sign(diff);
  }
  if (ka.length !== kb.length) return ka.length < kb.length ? -1 : 1;
  for (let i = 0; i < length; i++) {
    const diff = (ka[i]?.accent ?? 0) - (kb[i]?.accent ?? 0);
    if (diff) return Math.sign(diff);
  }
  if (caseSensitive)
    for (let i = 0; i < length; i++) {
      const diff = (ka[i]?.upper ?? 0) - (kb[i]?.upper ?? 0);
      if (diff) return Math.sign(diff);
    }
  return Math.sign(ignoredCount(a) - ignoredCount(b));
}

/** Numbers, text, logicals, errors: the order of kinds of value in an ascending sort. */
function kindRank(value: Exclude<CellValue, null>): number {
  if (typeof value === 'number') return 0;
  if (typeof value === 'string') return 1;
  if (typeof value === 'boolean') return 2;
  return 3;
}

/**
 * Compares two values that aren't blank, ascending as Excel sorts: numbers,
 * text, FALSE, TRUE, errors (all equal). Negate it for descending.
 */
export function compareValues(
  a: Exclude<CellValue, null>,
  b: Exclude<CellValue, null>,
  caseSensitive = false,
): number {
  const rank = kindRank(a) - kindRank(b);
  if (rank) return Math.sign(rank);
  if (typeof a === 'number' && typeof b === 'number') return Math.sign(a - b);
  if (typeof a === 'string' && typeof b === 'string') return compareText(a, b, caseSensitive);
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return 0;
}

/** How one level orders values. */
export interface ValueOrder {
  descending: boolean;
  caseSensitive: boolean;
  /** Order > Custom List: entries in their order, which values matching them (ignoring case) follow. */
  customList?: readonly string[];
}

function listIndexer(list: readonly string[]): (value: CellValue) => number {
  const index = new Map<string, number>();
  list.forEach((entry, i) => {
    const key = entry.trim().toUpperCase();
    if (!index.has(key)) index.set(key, i);
  });
  return (value) =>
    typeof value === 'string' ? (index.get(value.trim().toUpperCase()) ?? -1) : -1;
}

/**
 * A comparer for one level sorting by value. Blanks go last whichever way
 * it sorts. With a custom list, values on the list come first in the
 * list's order (reversed for descending), and the rest after them in the
 * usual order.
 */
export function valueComparer(order: ValueOrder): (a: CellValue, b: CellValue) => number {
  const { descending, caseSensitive, customList } = order;
  const listed = customList?.length ? listIndexer(customList) : undefined;
  const sign = descending ? -1 : 1;
  return (a, b) => {
    if (a === null || b === null) return a === null ? (b === null ? 0 : 1) : -1;
    if (listed) {
      const ia = listed(a);
      const ib = listed(b);
      if (ia >= 0 || ib >= 0) {
        if (ia < 0) return 1;
        if (ib < 0) return -1;
        return sign * Math.sign(ia - ib);
      }
      return compareValues(a, b, caseSensitive);
    }
    return sign * compareValues(a, b, caseSensitive);
  };
}
