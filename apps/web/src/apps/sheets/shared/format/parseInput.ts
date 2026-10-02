import { type CellValue, parseError } from '../model/values';
import type { DateSystem } from './dates';
import { compiledFormat, type FormatSection } from './formatCode';
import { parseTypedDateTime, type TypedToday } from './parseDateTime';

export interface ParseInputOptions {
  /** Today's date, whose year a typed date without one takes; the clock's otherwise. */
  today?: TypedToday;
  /** The cell's number format before the edit; General if it has none. */
  format?: string;
  dateSystem?: DateSystem;
}

/**
 * What typing `text` into a cell makes: a formula (the text as typed, with
 * its `=`), or a value and, when Excel changes it, the cell's new format.
 */
export type ParsedInput = { formula: string } | { value: CellValue; format?: string };

/** Excel keeps 15 significant digits of a typed number and drops the rest. */
const SIGNIFICANT_DIGITS = 15;

const NUMBER =
  /^(\()?([+-])?(\$)?([+-])?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?(%)?(\))?$/;
const FRACTION = /^([+-])?(\d+) +(\d+)\/(\d+)$/;

interface TypedNumber {
  value: number;
  format?: string;
  percent?: boolean;
}

/** The digits written, cut to 15 significant ones, as a number. */
function truncated(digits: string, exponent: number): number {
  const [whole = '', fraction = ''] = digits.split('.');
  const all = whole + fraction;
  const first = all.search(/[1-9]/);
  const kept =
    first < 0
      ? all
      : all.slice(0, first + SIGNIFICANT_DIGITS) +
        '0'.repeat(Math.max(all.length - first - SIGNIFICANT_DIGITS, 0));
  return Number(`${kept.slice(0, whole.length) || '0'}.${kept.slice(whole.length)}e${exponent}`);
}

function parseNumber(text: string): TypedNumber | undefined {
  const fraction = FRACTION.exec(text);
  if (fraction) {
    const [, sign, whole = '', num = '', den = ''] = fraction;
    if (Number(den) === 0) return undefined;
    const value = Number(whole) + Number(num) / Number(den);
    const wide = num.length > 1 || den.length > 1;
    return { value: sign === '-' ? -value : value, format: wide ? '# ??/??' : '# ?/?' };
  }
  const match = NUMBER.exec(text);
  if (!match) return undefined;
  const [, open, sign1, currency, sign2, digits = '', exponent, percent, close] = match;
  if (!open !== !close || (sign1 && sign2) || (open && (sign1 ?? sign2))) return undefined;
  if (percent && currency) return undefined;
  const negative = open !== undefined || (sign1 ?? sign2) === '-';
  const magnitude = truncated(digits.replaceAll(',', ''), Number(exponent ?? 0));
  if (!Number.isFinite(magnitude)) return undefined;
  let value = negative ? -magnitude : magnitude;
  const decimals = digits.includes('.') ? '.00' : '';
  let format: string | undefined;
  if (percent) {
    value /= 100;
    format = '0' + decimals + '%';
  } else if (currency) {
    const base = '$#,##0' + decimals;
    format = open ? `${base}_);(${base})` : base;
  } else if (exponent !== undefined) {
    format = '0.00E+00';
  } else if (digits.includes(',')) {
    format = '#,##0' + decimals;
  }
  // Parsing truncated digits can leave float noise below 15 digits.
  // Adding 0 turns -0 into 0, as Excel stores it.
  value = Number(value.toPrecision(SIGNIFICANT_DIGITS)) + 0;
  return { value, ...(format && { format }), ...(percent && { percent: true }) };
}

function firstSection(code: string | undefined): FormatSection | undefined {
  return code === undefined ? undefined : compiledFormat(code)?.numbers[0];
}

/**
 * The format a cell ends up with: a typed percentage always shows as one,
 * a date or time keeps a date format that shows what was typed, and any
 * other typed format replaces only General.
 */
function settle(existing: string, typed: string | undefined): string {
  if (typed === undefined) return existing;
  const before = firstSection(existing);
  const after = firstSection(typed);
  if (!before || before.kind === 'general') return typed;
  if (after?.percent) return before.kind === 'number' && before.percent > 0 ? existing : typed;
  if (after?.kind === 'date' && before.kind === 'date') {
    const shows = (before.date || !after.date) && (before.time || !after.time);
    return shows ? existing : typed;
  }
  return existing;
}

function isTextFormat(code: string | undefined): boolean {
  const compiled = code === undefined ? undefined : compiledFormat(code);
  return compiled?.numbers.length === 0 && compiled.text?.kind === 'text';
}

function currentYear(): TypedToday {
  return { year: new Date().getFullYear() };
}

/** A typed constant: a number, logical, error, date or time. */
function parseConstant(
  trimmed: string,
  options: ParseInputOptions,
): { value: CellValue; format?: string; percent?: boolean } | undefined {
  const number = parseNumber(trimmed);
  if (number) return number;
  const upper = trimmed.toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE') return { value: upper === 'TRUE' };
  const error = parseError(trimmed);
  if (error) return { value: error };
  const moment = parseTypedDateTime(
    trimmed,
    options.today ?? currentYear(),
    options.dateSystem ?? 1900,
  );
  return moment && { value: moment.serial, format: moment.format };
}

/**
 * Reads what was typed into a cell as en-US Excel does: `=` starts a
 * formula (as does `+` or `-` before anything but a number), `'` keeps the
 * rest as text, and numbers, percentages, currency, fractions, dates, times,
 * logicals and errors become values with the format to match. A cell
 * formatted as Text keeps whatever was typed as text.
 */
export function parseInput(text: string, options: ParseInputOptions = {}): ParsedInput {
  if (text === '') return { value: null };
  const existing = options.format ?? 'General';
  if (isTextFormat(existing)) return { value: text };
  if (text.startsWith("'")) return { value: text.slice(1) };
  if (text.startsWith('=')) return { formula: text };

  const trimmed = text.trim();
  const constant = trimmed === '' ? undefined : parseConstant(trimmed, options);
  if (!constant) {
    if (/^[+-]./.test(trimmed)) return { formula: '=' + trimmed };
    return { value: text };
  }

  let { value } = constant;
  const before = firstSection(existing);
  // Automatic percent entry: 5 typed into a percentage cell means 5%.
  if (
    typeof value === 'number' &&
    !constant.percent &&
    constant.format === undefined &&
    before?.kind === 'number' &&
    before.percent > 0 &&
    Math.abs(value) >= 1
  ) {
    value = Number((value / 100).toPrecision(SIGNIFICANT_DIGITS));
  }
  const format = settle(existing, constant.format);
  return format === existing ? { value } : { value, format };
}

/**
 * The number `text` stands for when a formula calculates with it, as Excel
 * reads text in `="3/4/2026"+0` or VALUE: numbers, percentages, currency,
 * fractions, and dates and times as serial numbers. Undefined for anything
 * else, logicals and errors included.
 */
export function readNumberText(
  text: string,
  dateSystem: DateSystem = 1900,
  today: TypedToday = currentYear(),
): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  return parseNumber(trimmed)?.value ?? parseTypedDateTime(trimmed, today, dateSystem)?.serial;
}
