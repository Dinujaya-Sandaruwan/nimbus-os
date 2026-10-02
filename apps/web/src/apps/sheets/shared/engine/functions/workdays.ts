import { dateToSerial, daysInMonth, isLeapYear, serialToDate, weekday } from '../../format/dates';
import { cellError, isCellError, type CellError } from '../../model/values';
import { type Value } from '../calcValues';
import { textToNumber } from '../coerce';

import { scalarArg } from './args';
import { dateNumberArg, dateSystem, maxSerial, serialArg } from './dateTime';
import { registerFunctions, type Arg, type CallContext } from './registry';

/**
 * Working days and fractions of years: NETWORKDAYS, WORKDAY, their .INTL
 * forms with a chosen weekend, and YEARFRAC.
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');

/** Which weekdays (0 Sunday to 6 Saturday) are the weekend. */
type Weekend = readonly boolean[];

/**
 * The .INTL weekend argument: 1-7 a pair of days (1 Saturday and Sunday,
 * 2 Sunday and Monday, ... 7 Friday and Saturday), 11-17 one day (11
 * Sunday ... 17 Saturday), or seven 0s and 1s from Monday, 1 for a day off.
 */
function weekendArg(arg: Arg | undefined): Weekend | CellError {
  const value = scalarArg(arg);
  if (value === null) return weekendArg(1);
  if (isCellError(value)) return value;
  if (typeof value === 'string') {
    if (!/^[01]{7}$/.test(value)) return VALUE;
    return Array.from({ length: 7 }, (_, day) => value[(day + 6) % 7] === '1');
  }
  if (typeof value !== 'number') return VALUE;
  const code = Math.trunc(value);
  const off =
    code >= 1 && code <= 7
      ? [(code + 5) % 7, (code + 6) % 7]
      : code >= 11 && code <= 17
        ? [code - 11]
        : undefined;
  if (!off) return NUM;
  return Array.from({ length: 7 }, (_, day) => off.includes(day));
}

/** The holiday dates in a range, an array or one value; blanks are skipped. */
function holidaysArg(arg: Arg | undefined, ctx: CallContext): Set<number> | CellError {
  const holidays = new Set<number>();
  if (arg === undefined || arg === null) return holidays;
  const matrix = ctx.matrix(arg as Value);
  if (isCellError(matrix)) return matrix;
  for (let row = 0; row < matrix.rows; row++) {
    for (let col = 0; col < matrix.cols; col++) {
      const value = matrix.get(row, col);
      if (value === null) continue;
      if (isCellError(value)) return value;
      const n =
        typeof value === 'number'
          ? value
          : typeof value === 'string'
            ? textToNumber(value, dateSystem(ctx))
            : undefined;
      if (n === undefined) return VALUE;
      const serial = Math.floor(n);
      if (serial < 0 || serial > maxSerial(ctx)) return NUM;
      holidays.add(serial);
    }
  }
  return holidays;
}

/** Working days from `start` to `end`, both counted; negative when `end` comes first. */
function networkdays(
  start: number,
  end: number,
  weekend: Weekend,
  holidays: Set<number>,
  ctx: CallContext,
): number {
  const system = dateSystem(ctx);
  const [lo, hi] = start <= end ? [start, end] : [end, start];
  const days = hi - lo + 1;
  const perWeek = weekend.filter((off) => !off).length;
  let count = Math.floor(days / 7) * perWeek;
  for (let serial = lo + days - (days % 7); serial <= hi; serial++) {
    if (!weekend[weekday(serial, system)]) count++;
  }
  for (const holiday of holidays) {
    if (holiday >= lo && holiday <= hi && !weekend[weekday(holiday, system)]) count--;
  }
  return start <= end ? count : -count;
}

/** The working day `days` working days after `start` (before it when negative). */
function workday(
  start: number,
  days: number,
  weekend: Weekend,
  holidays: Set<number>,
  ctx: CallContext,
): number | CellError {
  if (weekend.every(Boolean)) return VALUE;
  const max = maxSerial(ctx);
  if (Math.abs(days) > max) return NUM;
  const system = dateSystem(ctx);
  const step = Math.sign(days);
  let serial = start;
  for (let left = Math.abs(days); left > 0;) {
    serial += step;
    if (serial < 0 || serial > max) return NUM;
    if (!weekend[weekday(serial, system)] && !holidays.has(serial)) left--;
  }
  return serial;
}

function isEndOfFebruary(date: { year: number; month: number; day: number }): boolean {
  return date.month === 2 && date.day === daysInMonth(date.year, 2);
}

/** Whether a 29 February lies between two dates, both included. */
function holdsLeapDay(start: number, end: number, ctx: CallContext): boolean {
  const system = dateSystem(ctx);
  const from = serialToDate(start, system);
  const to = serialToDate(end, system);
  if (!from || !to) return false;
  for (let year = from.year; year <= to.year; year++) {
    if (!isLeapYear(year)) continue;
    const leapDay = serialOfDate(year, 2, 29, ctx);
    if (leapDay >= start && leapDay <= end) return true;
  }
  return false;
}

function serialOfDate(year: number, month: number, day: number, ctx: CallContext): number {
  // Every date asked for here is in a year that has a serial number.
  return dateToSerial(year, month, day, dateSystem(ctx)) ?? 0;
}

/**
 * YEARFRAC's fraction of a year from `start` to `end` (start first) by
 * day-count basis: 0 US 30/360, 1 actual/actual, 2 actual/360, 3
 * actual/365, 4 European 30/360. Bases 0 and 1 follow the rules found to
 * match Excel, which differ from DAYS360 at the end of February.
 */
function yearFrac(start: number, end: number, basis: number, ctx: CallContext): number {
  const system = dateSystem(ctx);
  const a = serialToDate(start, system) ?? { year: 1900, month: 1, day: 0 };
  const b = serialToDate(end, system) ?? { year: 1900, month: 1, day: 0 };
  const days360 = (d1: number, d2: number) =>
    ((b.year - a.year) * 360 + (b.month - a.month) * 30 + d2 - d1) / 360;
  switch (basis) {
    case 0: {
      let d1 = a.day;
      let d2 = b.day;
      if (isEndOfFebruary(a) && isEndOfFebruary(b)) d2 = 30;
      if (isEndOfFebruary(a)) d1 = 30;
      if (d2 === 31 && d1 >= 30) d2 = 30;
      if (d1 === 31) d1 = 30;
      return days360(d1, d2);
    }
    case 1: {
      const withinAYear =
        a.year === b.year ||
        (b.year === a.year + 1 && (a.month > b.month || (a.month === b.month && a.day >= b.day)));
      if (withinAYear) {
        const leap = a.year === b.year ? isLeapYear(a.year) : holdsLeapDay(start, end, ctx);
        return (end - start) / (leap ? 366 : 365);
      }
      const years = b.year - a.year + 1;
      const span = serialOfDate(b.year, 12, 31, ctx) + 1 - serialOfDate(a.year, 1, 1, ctx);
      return (end - start) / (span / years);
    }
    case 2:
      return (end - start) / 360;
    case 3:
      return (end - start) / 365;
    default:
      return days360(Math.min(a.day, 30), Math.min(b.day, 30));
  }
}

/** A whole-number count argument: text read as a number, truncated toward zero. */
function countArg(arg: Arg | undefined, ctx: CallContext): number | CellError {
  const n = dateNumberArg(arg, ctx);
  return isCellError(n) ? n : Math.trunc(n);
}

/** NETWORKDAYS and NETWORKDAYS.INTL. */
function countDays(args: readonly Arg[], ctx: CallContext, intl: boolean): number | CellError {
  const start = serialArg(args[0], ctx);
  if (isCellError(start)) return start;
  const end = serialArg(args[1], ctx);
  if (isCellError(end)) return end;
  const weekend = intl ? weekendArg(args[2]) : weekendArg(1);
  if (isCellError(weekend)) return weekend;
  const holidays = holidaysArg(intl ? args[3] : args[2], ctx);
  if (isCellError(holidays)) return holidays;
  return networkdays(start, end, weekend, holidays, ctx);
}

/** WORKDAY and WORKDAY.INTL. */
function stepDays(args: readonly Arg[], ctx: CallContext, intl: boolean): number | CellError {
  const start = serialArg(args[0], ctx);
  if (isCellError(start)) return start;
  const days = countArg(args[1], ctx);
  if (isCellError(days)) return days;
  const weekend = intl ? weekendArg(args[2]) : weekendArg(1);
  if (isCellError(weekend)) return weekend;
  const holidays = holidaysArg(intl ? args[3] : args[2], ctx);
  if (isCellError(holidays)) return holidays;
  return workday(start, days, weekend, holidays, ctx);
}

registerFunctions([
  {
    name: 'NETWORKDAYS',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'any'],
    call: (args, ctx) => countDays(args, ctx, false),
  },
  {
    name: 'NETWORKDAYS.INTL',
    minArgs: 2,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'any'],
    call: (args, ctx) => countDays(args, ctx, true),
  },
  {
    name: 'WORKDAY',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'any'],
    call: (args, ctx) => stepDays(args, ctx, false),
  },
  {
    name: 'WORKDAY.INTL',
    minArgs: 2,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'any'],
    call: (args, ctx) => stepDays(args, ctx, true),
  },
  {
    name: 'YEARFRAC',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([startArg, endArg, basisArg], ctx) => {
      const start = serialArg(startArg, ctx);
      if (isCellError(start)) return start;
      const end = serialArg(endArg, ctx);
      if (isCellError(end)) return end;
      const basis = countArg(basisArg, ctx);
      if (isCellError(basis)) return basis;
      if (basis < 0 || basis > 4) return NUM;
      return start <= end ? yearFrac(start, end, basis, ctx) : yearFrac(end, start, basis, ctx);
    },
  },
]);
