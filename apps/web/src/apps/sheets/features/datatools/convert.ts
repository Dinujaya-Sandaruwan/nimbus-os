import type { CellInput } from '../../shared/engine/engine';
import { dateToSerial, daysInMonth, MONTH_NAMES, type DateSystem } from '../../shared/format/dates';
import { parseInput } from '../../shared/format/parseInput';

/** The order a Date column reads day, month and year in. */
export type DateOrder = 'MDY' | 'DMY' | 'YMD' | 'MYD' | 'DYM' | 'YDM';

export const DATE_ORDERS: readonly DateOrder[] = ['MDY', 'DMY', 'YMD', 'MYD', 'DYM', 'YDM'];

/** Step 3's "Column data format" for one column. */
export type ColumnFormat =
  { kind: 'general' } | { kind: 'text' } | { kind: 'date'; order: DateOrder } | { kind: 'skip' };

export const GENERAL: ColumnFormat = Object.freeze({ kind: 'general' });

/** Advanced Text Import Settings: how numbers in the text are written. */
export interface NumberSettings {
  decimal: string;
  thousands: string;
  /** "Trailing minus for negative numbers": 12- is -12. */
  trailingMinus: boolean;
}

/** Excel's settings, from the en-US locale, which Reset goes back to. */
export const DEFAULT_NUMBER_SETTINGS: Readonly<NumberSettings> = Object.freeze({
  decimal: '.',
  thousands: ',',
  trailingMinus: true,
});

/** What a field turns into: the cell's input and, when it changes, its number format. */
export interface ConvertedField {
  input: CellInput;
  format?: string;
}

export interface ConvertOptions {
  numbers?: NumberSettings;
  dateSystem?: DateSystem;
  /** The year a General date without one falls in; the clock's otherwise. */
  year?: number;
}

/** The format Excel gives a cell a Date column filled. */
const DATE_FORMAT = 'm/d/yyyy';

/**
 * A number written with the Advanced settings, rewritten as en-US so the
 * input parser reads it; the text as it was when it isn't such a number.
 */
function normaliseNumber(text: string, numbers: NumberSettings): string {
  let out = text.trim();
  if (numbers.trailingMinus && /^[^-]*\d[^-]*-$/.test(out) && !/[/:]/.test(out))
    out = '-' + out.slice(0, -1);
  if (numbers.decimal === '.' && numbers.thousands === ',') return out === text.trim() ? text : out;
  if (!/^[-+($]*[\d.,'\s\u00a0]+[%)]*$/.test(out)) return text;
  let rewritten = '';
  for (const char of out) {
    if (char === numbers.decimal) rewritten += '.';
    else if (char === numbers.thousands) rewritten += ',';
    else if (char === '.' || char === ',') return text;
    else rewritten += char;
  }
  return rewritten;
}

function fullYear(text: string): number {
  const year = Number(text);
  if (text.length > 2) return year;
  return year < 30 ? 2000 + year : 1900 + year;
}

function monthNumber(text: string): number | undefined {
  if (/^\d{1,2}$/.test(text)) return Number(text);
  const lower = text.toLowerCase();
  if (lower.length < 3) return undefined;
  const index = MONTH_NAMES.findIndex((name) => name.toLowerCase().startsWith(lower));
  return index >= 0 ? index + 1 : undefined;
}

/** Splits run-together digits (20240131) by the order's field widths. */
function compactParts(text: string, order: DateOrder): string[] | undefined {
  if (!/^\d{6}$|^\d{8}$/.test(text)) return undefined;
  const yearWidth = text.length === 8 ? 4 : 2;
  const parts: string[] = [];
  let at = 0;
  for (const letter of order) {
    const width = letter === 'Y' ? yearWidth : 2;
    parts.push(text.slice(at, at + width));
    at += width;
  }
  return parts;
}

/**
 * A date read with day, month and year in `order`, as a serial; undefined
 * when the text isn't one. Parts can be split by / - . space or comma,
 * the month can be a name, and 20240131 runs them together.
 */
export function readOrderedDate(
  text: string,
  order: DateOrder,
  system: DateSystem = 1900,
): number | undefined {
  const trimmed = text.trim();
  const parts = compactParts(trimmed, order) ?? trimmed.split(/[/\-., ]+/).filter(Boolean);
  if (parts.length !== 3) return undefined;
  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;
  for (let index = 0; index < 3; index++) {
    const letter = order.charAt(index);
    const part = parts[index] ?? '';
    if (letter === 'M') month = monthNumber(part);
    else if (!/^\d+$/.test(part)) return undefined;
    else if (letter === 'Y' && part.length !== 3 && part.length <= 4) year = fullYear(part);
    else if (letter === 'D' && part.length <= 2) day = Number(part);
  }
  if (year === undefined || month === undefined || day === undefined) return undefined;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return dateToSerial(year, month, day, system);
}

/**
 * One field as its column's data format turns it into a cell: General
 * reads numbers, dates, logicals and formulas as typing would, Text keeps
 * it as text (formatted `@`), and Date reads it in the column's order,
 * leaving text that isn't a date as text. Skipped columns have no field.
 */
export function convertField(
  text: string,
  format: ColumnFormat,
  options: ConvertOptions = {},
): ConvertedField {
  if (text === '') return { input: null };
  const dateSystem = options.dateSystem ?? 1900;
  switch (format.kind) {
    case 'text':
    case 'skip':
      return { input: text, format: '@' };
    case 'date': {
      const serial = readOrderedDate(text, format.order, dateSystem);
      return serial === undefined ? { input: text } : { input: serial, format: DATE_FORMAT };
    }
    case 'general': {
      const parsed = parseInput(normaliseNumber(text, options.numbers ?? DEFAULT_NUMBER_SETTINGS), {
        dateSystem,
        today: options.year === undefined ? undefined : { year: options.year },
      });
      if ('formula' in parsed) return { input: { formula: parsed.formula } };
      return parsed.format === undefined
        ? { input: parsed.value }
        : { input: parsed.value, format: parsed.format };
    }
  }
}

/** A step 3 preview column's heading: its format's name. */
export function formatHeading(format: ColumnFormat): string {
  switch (format.kind) {
    case 'general':
      return 'General';
    case 'text':
      return 'Text';
    case 'date':
      return format.order;
    case 'skip':
      return 'Skip Column';
  }
}
