import { compareValues, textToNumber, toNumber, toText } from '../../../shared/engine/coerce';
import type { FormulaResult } from '../../../shared/engine/engine';
import { serialToDate, weekday, type DateSystem } from '../../../shared/format/dates';
import type { CfOperator, TextRuleType, TimePeriod } from '../../../shared/model/conditionalFormat';
import { isCellError, type CellValue } from '../../../shared/model/values';

/**
 * The tests Highlight Cells Rules make of one cell, as the formulas Excel
 * writes for them would: Cell Value comparisons as `=` and `<` compare
 * (a blank is 0, text sorts after numbers, case is ignored), Text that
 * Contains as SEARCH with its wildcards, A Date Occurring as TODAY().
 */

/** A formula's result as one value: a range or array gives its first. */
export function firstValue(result: FormulaResult): CellValue {
  return Array.isArray(result) ? (result[0]?.[0] ?? null) : result;
}

/** Whether a formula rule's result formats the cell: TRUE, or a number other than 0. */
export function isTruthy(value: CellValue): boolean {
  return value === true || (typeof value === 'number' && value !== 0);
}

/** Whether `value` passes a Cell Value comparison; an error on either side never does. */
export function compareCell(
  operator: CfOperator,
  value: CellValue,
  a: CellValue,
  b: CellValue = null,
): boolean {
  if (isCellError(value) || isCellError(a)) return false;
  const c = compareValues(value, a);
  switch (operator) {
    case 'equal':
      return c === 0;
    case 'notEqual':
      return c !== 0;
    case 'greaterThan':
      return c > 0;
    case 'lessThan':
      return c < 0;
    case 'greaterThanOrEqual':
      return c >= 0;
    case 'lessThanOrEqual':
      return c <= 0;
    case 'between':
    case 'notBetween': {
      if (isCellError(b)) return false;
      // The two bounds may come either way round.
      const low = compareValues(a, b) <= 0 ? a : b;
      const high = low === a ? b : a;
      const inside = compareValues(value, low) >= 0 && compareValues(value, high) <= 0;
      return operator === 'between' ? inside : !inside;
    }
  }
}

/** SEARCH's pattern as a regular expression: `*` any run, `?` any character, `~` escapes. */
export function wildcardRegex(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern.charAt(i);
    if (ch === '~' && i + 1 < pattern.length) source += escape(pattern.charAt(++i));
    else if (ch === '*') source += '[\\s\\S]*';
    else if (ch === '?') source += '[\\s\\S]';
    else source += escape(ch);
  }
  return new RegExp(source, 'i');
}

function escape(ch: string): string {
  return ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** Whether `value` passes a text rule looking for `find`, as SEARCH, LEFT and RIGHT would. */
export function matchText(type: TextRuleType, value: CellValue, find: CellValue): boolean {
  const text = isCellError(value) ? value : toText(value);
  const needle = isCellError(find) ? find : toText(find);
  if (typeof text !== 'string' || typeof needle !== 'string') return type === 'notContainsText';
  switch (type) {
    case 'containsText':
    case 'notContainsText': {
      // SEARCH("", x) finds at 1; anything else needs a match.
      const found = needle === '' || wildcardRegex(needle).test(text);
      return type === 'containsText' ? found : !found;
    }
    case 'beginsWith':
      return text.toLowerCase().startsWith(needle.toLowerCase());
    case 'endsWith':
      return text.toLowerCase().endsWith(needle.toLowerCase());
  }
}

/** `LEN(TRIM(A1))=0`: empty, or only spaces. Errors are neither blank nor not. */
export function isBlankText(value: CellValue): boolean | undefined {
  if (isCellError(value)) return undefined;
  const text = toText(value);
  return typeof text === 'string' && text.trim() === '';
}

function monthIndex(serial: number, system: DateSystem): number | undefined {
  const date = serialToDate(serial, system);
  return date && date.year * 12 + date.month;
}

/** Whether a date falls in A Date Occurring's period, weeks running Sunday to Saturday. */
export function inTimePeriod(
  period: TimePeriod,
  value: CellValue,
  today: number,
  system: DateSystem = 1900,
): boolean {
  if (value === null || isCellError(value)) return false;
  const n = toNumber(value);
  if (typeof n !== 'number') return false;
  const day = Math.floor(n);
  const ago = today - day;
  const w = weekday(today, system) + 1;
  switch (period) {
    case 'today':
      return ago === 0;
    case 'yesterday':
      return ago === 1;
    case 'tomorrow':
      return ago === -1;
    case 'last7Days':
      return ago >= 0 && ago <= 6;
    case 'lastWeek':
      return ago >= w && ago < w + 7;
    case 'thisWeek':
      return ago <= w - 1 && -ago <= 7 - w;
    case 'nextWeek':
      return -ago > 7 - w && -ago < 15 - w;
    case 'lastMonth':
    case 'thisMonth':
    case 'nextMonth': {
      const at = monthIndex(n, system);
      const now = monthIndex(today, system);
      if (at === undefined || now === undefined) return false;
      const shift = period === 'lastMonth' ? -1 : period === 'nextMonth' ? 1 : 0;
      return at === now + shift;
    }
  }
}

/**
 * What Duplicate Values compares a value as, or undefined for values it
 * skips (blanks and errors). Case is ignored, and text that reads as a
 * number matches that number, as COUNTIF matches.
 */
export function duplicateKey(value: CellValue): string | undefined {
  if (value === null || isCellError(value)) return undefined;
  if (typeof value === 'number') return `n${String(value)}`;
  if (typeof value === 'boolean') return `b${String(value)}`;
  const n = textToNumber(value);
  return n === undefined ? `s${value.toLowerCase()}` : `n${String(n)}`;
}
