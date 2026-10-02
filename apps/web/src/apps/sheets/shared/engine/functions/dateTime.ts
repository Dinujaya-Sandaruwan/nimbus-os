import {
  DATE_1904_OFFSET,
  MAX_DATE_SERIAL,
  dateToSerial,
  dayOfYear,
  daysInMonth,
  serialToDate,
  timeToSerial,
  weekday,
  type DateSystem,
} from '../../format/dates';
import { parseTypedDateTime } from '../../format/parseDateTime';
import { cellError, isCellError, type CellError } from '../../model/values';
import { textToNumber } from '../coerce';

import { scalarArg } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';

/**
 * Date & Time functions. Serial numbers count days from the workbook's
 * date system (`ctx.date1904`), with Excel's fictitious 29 February 1900;
 * the calendar arithmetic lives in format/dates.ts.
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');

const MS_PER_DAY = 86_400_000;
/** Days from Excel's day 0 (1899-12-30, given the 1900 leap-year bug) to 1970-01-01. */
const UNIX_EPOCH_SERIAL = 25569;

/** A moment as a date serial number in the computer's time zone. */
export function serialFromTime(ms: number, date1904: boolean): number {
  const local = ms - new Date(ms).getTimezoneOffset() * 60_000;
  return local / MS_PER_DAY + UNIX_EPOCH_SERIAL - (date1904 ? DATE_1904_OFFSET : 0);
}

export function dateSystem(ctx: CallContext): DateSystem {
  return ctx.date1904 ? 1904 : 1900;
}

/** The last serial number that is a date, 31 December 9999, in the workbook's system. */
export function maxSerial(ctx: CallContext): number {
  return ctx.date1904 ? MAX_DATE_SERIAL - DATE_1904_OFFSET : MAX_DATE_SERIAL;
}

/** A 'value' argument as a number, reading text as a date in the workbook's system. */
export function dateNumberArg(arg: Arg | undefined, ctx: CallContext): number | CellError {
  const value = scalarArg(arg);
  switch (typeof value) {
    case 'number':
      return value;
    case 'boolean':
      return value ? 1 : 0;
    case 'string':
      return textToNumber(value, dateSystem(ctx)) ?? VALUE;
    default:
      return value ?? 0;
  }
}

/** A 'value' argument as a whole date serial number: #NUM! outside 0 to 9999-12-31. */
export function serialArg(arg: Arg | undefined, ctx: CallContext): number | CellError {
  const n = dateNumberArg(arg, ctx);
  if (isCellError(n)) return n;
  const serial = Math.floor(n);
  return serial < 0 || serial > maxSerial(ctx) ? NUM : serial;
}

/** The calendar date of a serial argument. */
function dateArg(
  arg: Arg | undefined,
  ctx: CallContext,
): { year: number; month: number; day: number } | CellError {
  const serial = serialArg(arg, ctx);
  if (isCellError(serial)) return serial;
  return serialToDate(serial, dateSystem(ctx)) ?? NUM;
}

/** A whole-number 'value' argument, truncated toward zero. */
function wholeArg(arg: Arg | undefined): number | CellError {
  const value = scalarArg(arg);
  if (typeof value === 'string') {
    const n = textToNumber(value);
    return n === undefined ? VALUE : Math.trunc(n);
  }
  if (isCellError(value)) return value;
  return Math.trunc(typeof value === 'boolean' ? Number(value) : (value ?? 0));
}

/** The time of day of a serial argument in whole seconds, rounded to the nearest one. */
function secondsArg(arg: Arg | undefined, ctx: CallContext): number | CellError {
  const n = dateNumberArg(arg, ctx);
  if (isCellError(n)) return n;
  if (n < 0 || n >= maxSerial(ctx) + 1) return NUM;
  return Math.round((n - Math.floor(n)) * 86_400) % 86_400;
}

/** The serial number of a date, or #NUM! where DATE gives it. */
function serialOf(year: number, month: number, day: number, ctx: CallContext): number | CellError {
  return dateToSerial(year, month, day, dateSystem(ctx)) ?? NUM;
}

/** WEEKDAY's return types: the weekday (0 Sunday) numbered 1, and the number it starts at. */
const WEEKDAY_TYPES: Partial<Record<number, { first: number; base: number }>> = {
  1: { first: 0, base: 1 },
  2: { first: 1, base: 1 },
  3: { first: 1, base: 0 },
  11: { first: 1, base: 1 },
  12: { first: 2, base: 1 },
  13: { first: 3, base: 1 },
  14: { first: 4, base: 1 },
  15: { first: 5, base: 1 },
  16: { first: 6, base: 1 },
  17: { first: 0, base: 1 },
};

/** WEEKNUM's return types: the weekday (0 Sunday) a week starts on. */
const WEEK_STARTS: Partial<Record<number, number>> = {
  1: 0,
  2: 1,
  11: 1,
  12: 2,
  13: 3,
  14: 4,
  15: 5,
  16: 6,
  17: 0,
};

/** ISO 8601's week number: weeks start on Monday, week 1 holds the year's first Thursday. */
function isoWeek(serial: number, system: DateSystem): number {
  const monday0 = (weekday(serial, system) + 6) % 7;
  const thursday = serial - monday0 + 3;
  // Before the first serial: Excel's 1 January 1900 is a Sunday in 1899's
  // week 52, and 1 January 1904 a Friday in 1903's week 53.
  if (thursday < 1) return system === 1904 ? 53 : 52;
  return Math.floor(((dayOfYear(thursday, system) ?? 1) - 1) / 7) + 1;
}

function weekNum(serial: number, start: number, system: DateSystem): number {
  const day = dayOfYear(serial, system) ?? 0;
  const jan1 = serial - day + 1;
  const offset = (weekday(jan1, system) - start + 7) % 7;
  return Math.floor((day - 1 + offset) / 7) + 1;
}

/**
 * DATEDIF's count of whole units from `start` to `end`. "md" keeps Excel's
 * known quirk: when the end's day is before the start's, it counts from
 * the start's day in the month before the end's, rolled over as DATE rolls
 * it, so 31 January to 1 March is -2.
 */
function datedif(start: number, end: number, unit: string, ctx: CallContext): number | CellError {
  const system = dateSystem(ctx);
  const a = serialToDate(start, system);
  const b = serialToDate(end, system);
  if (!a || !b) return NUM;
  const months = (b.year - a.year) * 12 + b.month - a.month - (b.day < a.day ? 1 : 0);
  switch (unit) {
    case 'd':
      return end - start;
    case 'm':
      return months;
    case 'y':
      return Math.floor(months / 12);
    case 'ym':
      return months % 12;
    case 'md': {
      if (b.day >= a.day) return b.day - a.day;
      const from = serialOf(b.year, b.month - 1, a.day, ctx);
      return isCellError(from) ? from : end - from;
    }
    case 'yd': {
      let from = serialOf(b.year, a.month, a.day, ctx);
      if (!isCellError(from) && from > end) from = serialOf(b.year - 1, a.month, a.day, ctx);
      return isCellError(from) ? from : end - from;
    }
    default:
      return NUM;
  }
}

/** DAYS360: the US (NASD) method, or with `european` the European one. */
export function days360(start: number, end: number, european: boolean, ctx: CallContext): number {
  const system = dateSystem(ctx);
  const a = serialToDate(start, system) ?? { year: 1900, month: 1, day: 0 };
  const b = serialToDate(end, system) ?? { year: 1900, month: 1, day: 0 };
  let d1 = a.day;
  let d2 = b.day;
  if (european) {
    d1 = Math.min(d1, 30);
    d2 = Math.min(d2, 30);
  } else {
    if (d1 === 31 || (a.month === 2 && d1 === daysInMonth(a.year, 2))) d1 = 30;
    if (d2 === 31 && d1 === 30) d2 = 30;
  }
  return (b.year - a.year) * 360 + (b.month - a.month) * 30 + d2 - d1;
}

/** Text read as a date and time, as DATEVALUE and TIMEVALUE read it. */
function typedSerial(arg: Arg | undefined, ctx: CallContext) {
  const text = scalarArg(arg);
  if (isCellError(text)) return text;
  if (typeof text !== 'string') return VALUE;
  const today = { year: new Date(ctx.now()).getFullYear() };
  return parseTypedDateTime(text.trim(), today, dateSystem(ctx)) ?? VALUE;
}

registerFunctions([
  {
    name: 'NOW',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => serialFromTime(ctx.now(), ctx.date1904),
  },
  {
    name: 'TODAY',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => Math.floor(serialFromTime(ctx.now(), ctx.date1904)),
  },
  {
    name: 'DATE',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([y, m, d], ctx) => {
      const parts = [wholeArg(y), wholeArg(m), wholeArg(d)];
      const error = parts.find(isCellError);
      if (error) return error;
      const [year = 0, month = 0, day = 0] = parts as number[];
      return serialOf(year, month, day, ctx);
    },
  },
  {
    name: 'TIME',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([h, m, s]) => {
      const parts = [wholeArg(h), wholeArg(m), wholeArg(s)];
      const error = parts.find(isCellError);
      if (error) return error;
      const [hour = 0, minute = 0, second = 0] = parts as number[];
      if (Math.max(hour, minute, second) > 32767) return NUM;
      return timeToSerial(hour, minute, second) ?? NUM;
    },
  },
  ...(['YEAR', 'MONTH', 'DAY'] as const).map((name) => ({
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'] as const,
    call: ([arg]: readonly Arg[], ctx: CallContext) => {
      const date = dateArg(arg, ctx);
      if (isCellError(date)) return date;
      return name === 'YEAR' ? date.year : name === 'MONTH' ? date.month : date.day;
    },
  })),
  ...(['HOUR', 'MINUTE', 'SECOND'] as const).map((name) => ({
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'] as const,
    call: ([arg]: readonly Arg[], ctx: CallContext) => {
      const seconds = secondsArg(arg, ctx);
      if (isCellError(seconds)) return seconds;
      if (name === 'HOUR') return Math.floor(seconds / 3600);
      return name === 'MINUTE' ? Math.floor(seconds / 60) % 60 : seconds % 60;
    },
  })),
  {
    name: 'WEEKDAY',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([date, type], ctx) => {
      const serial = serialArg(date, ctx);
      if (isCellError(serial)) return serial;
      const kind = type === undefined || type === null ? 1 : wholeArg(type);
      if (isCellError(kind)) return kind;
      const rule = WEEKDAY_TYPES[kind];
      if (!rule) return NUM;
      return ((weekday(serial, dateSystem(ctx)) - rule.first + 7) % 7) + rule.base;
    },
  },
  {
    name: 'WEEKNUM',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([date, type], ctx) => {
      const serial = serialArg(date, ctx);
      if (isCellError(serial)) return serial;
      const kind = type === undefined || type === null ? 1 : wholeArg(type);
      if (isCellError(kind)) return kind;
      if (kind === 21) return isoWeek(serial, dateSystem(ctx));
      const start = WEEK_STARTS[kind];
      return start === undefined ? NUM : weekNum(serial, start, dateSystem(ctx));
    },
  },
  {
    name: 'ISOWEEKNUM',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([date], ctx) => {
      const serial = serialArg(date, ctx);
      return isCellError(serial) ? serial : isoWeek(serial, dateSystem(ctx));
    },
  },
  ...(['EDATE', 'EOMONTH'] as const).map((name) => ({
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'] as const,
    call: ([start, months]: readonly Arg[], ctx: CallContext) => {
      const date = dateArg(start, ctx);
      if (isCellError(date)) return date;
      const n = wholeArg(months);
      if (isCellError(n)) return n;
      const month = date.month + n;
      if (name === 'EOMONTH') return serialOf(date.year, month + 1, 0, ctx);
      // The same day of the month, or the month's last day when it is shorter.
      // DATE rolls the months over; a year before 1900 is then #NUM!.
      const year = date.year + Math.floor((month - 1) / 12);
      const inYear = ((((month - 1) % 12) + 12) % 12) + 1;
      const day = Math.min(date.day, daysInMonth(year, inYear));
      return serialOf(date.year, month, day, ctx);
    },
  })),
  {
    name: 'DATEDIF',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([startArg, endArg, unitArg], ctx) => {
      const start = serialArg(startArg, ctx);
      if (isCellError(start)) return start;
      const end = serialArg(endArg, ctx);
      if (isCellError(end)) return end;
      const unit = scalarArg(unitArg);
      if (isCellError(unit)) return unit;
      if (typeof unit !== 'string') return NUM;
      return start > end ? NUM : datedif(start, end, unit.toLowerCase(), ctx);
    },
  },
  {
    name: 'DAYS',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([endArg, startArg], ctx) => {
      const end = serialArg(endArg, ctx);
      if (isCellError(end)) return end;
      const start = serialArg(startArg, ctx);
      return isCellError(start) ? start : end - start;
    },
  },
  {
    name: 'DAYS360',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([startArg, endArg, method], ctx) => {
      const start = serialArg(startArg, ctx);
      if (isCellError(start)) return start;
      const end = serialArg(endArg, ctx);
      if (isCellError(end)) return end;
      const european = wholeArg(method);
      if (isCellError(european)) return european;
      return days360(start, end, european !== 0, ctx);
    },
  },
  {
    name: 'DATEVALUE',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([text], ctx) => {
      const typed = typedSerial(text, ctx);
      if (isCellError(typed)) return typed;
      if (!typed.date) return VALUE;
      const serial = Math.floor(typed.serial);
      return serial < 0 || serial > maxSerial(ctx) ? VALUE : serial;
    },
  },
  {
    name: 'TIMEVALUE',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([text], ctx) => {
      const typed = typedSerial(text, ctx);
      if (isCellError(typed)) return typed;
      // Typed times are whole milliseconds; rounding to one drops the
      // digits the date part took from the fraction.
      const ms = Math.round((typed.serial - Math.floor(typed.serial)) * MS_PER_DAY);
      return ms / MS_PER_DAY;
    },
  },
]);
