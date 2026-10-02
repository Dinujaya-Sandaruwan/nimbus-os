import { cellError, isCellError, type CellError } from '../model/values';

import type { Scalar } from './calcValues';
import { numberToText } from './numberText';

/**
 * Excel's rules for turning one kind of value into another, and for
 * comparing values, as operators and functions use them.
 */

/** Excel's limit on the length of text in a cell or formula result. */
export const MAX_TEXT_LENGTH = 32767;

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');

/** Reads text as a number, or gives undefined. */
export type TextNumberParser = (text: string) => number | undefined;

const NUMBER_TEXT =
  /^(\()?\s*([+-])?\s*(\$)?\s*([+-])?\s*(\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?\s*(%)?\s*(\))?$/i;

/**
 * Reads text the way Excel reads it in arithmetic: `"1.5"`, `" 2 "`,
 * `"1,000"`, `"$5"`, `"-$5"`, `"50%"`, `"(3)"` for -3, `"1e3"`. Dates and
 * times are added by the format module through setTextNumberParser.
 */
export function parseNumberText(text: string): number | undefined {
  const m = NUMBER_TEXT.exec(text.trim());
  if (!m) return undefined;
  const [, open, sign1, , sign2, digits = '', exponent = '', percent, close] = m;
  if (Boolean(open) !== Boolean(close) || (sign1 && sign2) || (open && (sign1 ?? sign2)))
    return undefined;
  const negative = Boolean(open) || (sign1 ?? sign2) === '-';
  const n = Number(digits.replace(/,/g, '') + exponent) * (percent ? 0.01 : 1);
  return Number.isFinite(n) ? (negative ? -n : n) : undefined;
}

let textNumberParser: TextNumberParser = parseNumberText;

/**
 * Replaces how text is read as a number in arithmetic, criteria and
 * VALUE, so the format module can add dates, times and fractions. The
 * replacement should fall back on parseNumberText.
 */
export function setTextNumberParser(parser: TextNumberParser): void {
  textNumberParser = parser;
}

/** Text as a number by the current parser, or undefined. */
export function textToNumber(text: string): number | undefined {
  return textNumberParser(text);
}

/** A value as a number, as `+` sees it: blank is 0, TRUE 1, text is read or #VALUE!. */
export function toNumber(value: Scalar): number | CellError {
  switch (typeof value) {
    case 'number':
      return value;
    case 'boolean':
      return value ? 1 : 0;
    case 'string':
      return textToNumber(value) ?? VALUE;
    default:
      return value ?? 0;
  }
}

/** A value as text, as `&` sees it: blank is "", numbers as a General cell shows them. */
export function toText(value: Scalar): string | CellError {
  switch (typeof value) {
    case 'string':
      return value;
    case 'number':
      return numberToText(value);
    case 'boolean':
      return value ? 'TRUE' : 'FALSE';
    default:
      return value ?? '';
  }
}

/** A value as a logical, as IF sees it: numbers are TRUE unless 0, "TRUE"/"FALSE" are read. */
export function toBool(value: Scalar): boolean | CellError {
  switch (typeof value) {
    case 'boolean':
      return value;
    case 'number':
      return value !== 0;
    case 'string': {
      const upper = value.toUpperCase();
      return upper === 'TRUE' ? true : upper === 'FALSE' ? false : VALUE;
    }
    default:
      return value ?? false;
  }
}

/** A finite number, or #NUM! for overflow and NaN. */
export function checkNumber(n: number): number | CellError {
  return Number.isFinite(n) ? n : NUM;
}

/** Text no longer than a cell holds, or #VALUE!. */
export function checkText(text: string): string | CellError {
  return text.length > MAX_TEXT_LENGTH ? VALUE : text;
}

const collator = new Intl.Collator('en', { sensitivity: 'accent' });

/** Orders text as Excel does: ignoring case, not accents. */
export function compareText(a: string, b: string): number {
  if (a === b) return 0;
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA === lowerB) return 0;
  return Math.sign(collator.compare(lowerA, lowerB));
}

/** Whether two numbers are equal to Excel's 15 significant digits. */
export function numbersEqual(a: number, b: number): boolean {
  return a === b || Math.abs(a - b) <= 1e-15 * Math.max(Math.abs(a), Math.abs(b));
}

function typeRank(value: number | string | boolean): number {
  return typeof value === 'number' ? 0 : typeof value === 'string' ? 1 : 2;
}

/**
 * Compares two values that aren't errors, as `<`, `=` and sorting do:
 * numbers before text before logicals; a blank takes the other side's
 * type (0, "" or FALSE). Gives -1, 0 or 1.
 */
export function compareValues(
  a: number | string | boolean | null,
  b: number | string | boolean | null,
): number {
  a ??= typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
  b ??= typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
  const rankA = typeRank(a);
  const rankB = typeRank(b);
  if (rankA !== rankB) return rankA < rankB ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number')
    return numbersEqual(a, b) ? 0 : a < b ? -1 : 1;
  if (typeof a === 'string' && typeof b === 'string') return compareText(a, b);
  return a === b ? 0 : a ? 1 : -1;
}

/** The value itself if it is an error. */
export function errorOf(value: unknown): CellError | undefined {
  return isCellError(value) ? value : undefined;
}
