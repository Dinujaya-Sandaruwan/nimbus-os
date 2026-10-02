import type { CellError } from '../../model/values';
import {
  dateToSerial,
  daysInMonth,
  isLeapYear,
  serialToDate,
  type DateSystem,
} from '../../format/dates';

import { NUM } from './financeArgs';

/**
 * Day counting for the bond and security functions: Excel's day-count
 * bases and the coupon dates counted back from maturity.
 *
 * Bases: 0 US (NASD) 30/360, 1 actual/actual, 2 actual/360, 3 actual/365,
 * 4 European 30/360.
 */

export type Basis = 0 | 1 | 2 | 3 | 4;

/** Coupons a year: annual, semiannual or quarterly. */
export type Frequency = 1 | 2 | 4;

/**
 * A date as the coupon functions step through it: the day it was given
 * (`origDay`), and whether that was the last of its month, so that coupon
 * dates counted back from a maturity on 30 June fall on 31 December.
 */
export interface BondDate {
  readonly year: number;
  readonly month: number;
  readonly origDay: number;
  readonly lastDay: boolean;
}

/** A date argument: truncated to a whole day; #NUM! when it isn't a date. */
export function readDate(n: number, system: DateSystem): number | CellError {
  const day = Math.trunc(n);
  return serialToDate(day, system) ? day : NUM;
}

/** A basis argument, truncated; #NUM! outside 0 to 4. */
export function readBasis(n: number): Basis | CellError {
  const basis = Math.trunc(n);
  return basis >= 0 && basis <= 4 ? (basis as Basis) : NUM;
}

/** A frequency argument, truncated; #NUM! unless 1, 2 or 4. */
export function readFrequency(n: number): Frequency | CellError {
  const frequency = Math.trunc(n);
  return frequency === 1 || frequency === 2 || frequency === 4 ? frequency : NUM;
}

/** The date system of the calculating workbook. */
export function systemOf(date1904: boolean): DateSystem {
  return date1904 ? 1904 : 1900;
}

export function bondDate(serial: number, system: DateSystem): BondDate {
  const date = serialToDate(serial, system) ?? { year: 1900, month: 1, day: 1 };
  const day = Math.max(date.day, 1);
  return {
    year: date.year,
    month: date.month,
    origDay: day,
    lastDay: day >= daysInMonth(date.year, date.month),
  };
}

/** The day of the month a BondDate falls on in the calendar. */
function realDay(date: BondDate): number {
  const last = daysInMonth(date.year, date.month);
  return date.lastDay ? last : Math.min(date.origDay, last);
}

/** The day of the month in a 30-day month (bases 0 and 4): the month's last day is the 30th. */
function day30(date: BondDate): number {
  const day = Math.min(date.origDay, 30);
  return date.lastDay || day >= daysInMonth(date.year, date.month) ? 30 : day;
}

const thirtyDay = (basis: Basis): boolean => basis === 0 || basis === 4;

function dayOf(date: BondDate, basis: Basis): number {
  return thirtyDay(basis) ? day30(date) : realDay(date);
}

/** A date moved by whole months, keeping its day (and end-of-month) rule. */
export function addMonths(date: BondDate, months: number): BondDate {
  const index = date.year * 12 + (date.month - 1) + months;
  return { ...date, year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The serial number of a BondDate. */
export function serialOf(date: BondDate, system: DateSystem): number {
  return dateToSerial(date.year, date.month, realDay(date), system) ?? 0;
}

/** Orders two dates as the coupon functions do; -1, 0 or 1. */
export function compareDates(a: BondDate, b: BondDate, basis: Basis): number {
  if (a.year !== b.year) return a.year < b.year ? -1 : 1;
  if (a.month !== b.month) return a.month < b.month ? -1 : 1;
  const dayA = dayOf(a, basis);
  const dayB = dayOf(b, basis);
  if (dayA !== dayB) return dayA < dayB ? -1 : 1;
  if (a.lastDay || b.lastDay) return a.lastDay === b.lastDay ? 0 : a.lastDay ? 1 : -1;
  return Math.sign(a.origDay - b.origDay);
}

/**
 * Days from one date to another by the basis: 30-day months for bases 0
 * and 4 (with the US rules for month ends and February in basis 0), the
 * calendar otherwise. Never negative.
 */
export function daysBetween(
  from: BondDate,
  to: BondDate,
  basis: Basis,
  system: DateSystem,
): number {
  if (compareDates(from, to, basis) > 0) return daysBetween(to, from, basis, system);
  if (!thirtyDay(basis)) return serialOf(to, system) - serialOf(from, system);
  let fromDay = day30(from);
  let toDay = day30(to);
  if (basis === 0) {
    if ((from.month === 2 || fromDay < 30) && to.origDay === 31) toDay = 31;
    else if (to.month === 2 && to.lastDay) toDay = daysInMonth(to.year, 2);
  } else {
    if (from.month === 2 && fromDay === 30) fromDay = daysInMonth(from.year, 2);
    if (to.month === 2 && toDay === 30) toDay = daysInMonth(to.year, 2);
  }
  const diff = (to.year - from.year) * 360 + (to.month - from.month) * 30 + toDay - fromDay;
  return Math.max(diff, 0);
}

/** The days in a year by the basis, as the coupon functions take it. */
export function basisYearDays(basis: Basis): number {
  return basis === 3 ? 365 : 360;
}

/**
 * The fraction of a year between two serials, as YEARFRAC gives it. Basis
 * 1 divides by 365 or 366 when the dates are at most a year apart (366 if
 * a 29 February falls between them) and by the average year length of the
 * years spanned otherwise.
 */
export function yearFrac(start: number, end: number, basis: Basis, system: DateSystem): number {
  if (start === end) return 0;
  if (start > end) return yearFrac(end, start, basis, system);
  const a = serialToDate(start, system) ?? { year: 1900, month: 1, day: 1 };
  const b = serialToDate(end, system) ?? a;
  let d1 = a.day;
  let d2 = b.day;
  const lastOfFeb = (year: number, day: number) => day === (isLeapYear(year) ? 29 : 28);
  switch (basis) {
    case 0: {
      if (d1 === 31) d1 = 30;
      if (d1 === 30 && d2 === 31) d2 = 30;
      else if (a.month === 2 && lastOfFeb(a.year, d1)) {
        d1 = 30;
        if (b.month === 2 && lastOfFeb(b.year, d2)) d2 = 30;
      }
      return ((b.year - a.year) * 360 + (b.month - a.month) * 30 + (d2 - d1)) / 360;
    }
    case 4:
      if (d1 === 31) d1 = 30;
      if (d2 === 31) d2 = 30;
      return ((b.year - a.year) * 360 + (b.month - a.month) * 30 + (d2 - d1)) / 360;
    case 2:
      return (end - start) / 360;
    case 3:
      return (end - start) / 365;
    default: {
      const withinYear =
        a.year === b.year ||
        (b.year === a.year + 1 && (a.month > b.month || (a.month === b.month && a.day >= b.day)));
      let yearLength: number;
      if (withinYear) {
        const leapDay =
          (a.year === b.year && isLeapYear(a.year)) ||
          (isLeapYear(a.year) &&
            (a.month < 2 || (a.month === 2 && a.day <= 29)) &&
            a.year !== b.year) ||
          (isLeapYear(b.year) && (b.month > 2 || (b.month === 2 && b.day === 29)));
        yearLength = leapDay ? 366 : 365;
      } else {
        let days = 0;
        for (let year = a.year; year <= b.year; year++) days += isLeapYear(year) ? 366 : 365;
        yearLength = days / (b.year - a.year + 1);
      }
      return (end - start) / yearLength;
    }
  }
}

/** The coupon dates around a settlement date, counted back from maturity. */
export interface CouponPeriod {
  /** The coupon date on or before settlement (COUPPCD). */
  previous: BondDate;
  /** The coupon date after settlement (COUPNCD). */
  next: BondDate;
  /** Coupons left from settlement to maturity (COUPNUM). */
  count: number;
}

/** Where settlement falls among the coupons of a bond maturing on `maturity`. */
export function couponPeriod(
  settlement: BondDate,
  maturity: BondDate,
  frequency: Frequency,
  basis: Basis,
): CouponPeriod {
  const step = 12 / frequency;
  // Start from the maturity's date in the settlement year, then step back.
  let previous: BondDate = { ...maturity, year: settlement.year };
  if (compareDates(previous, settlement, basis) < 0) previous = addMonths(previous, 12);
  while (compareDates(previous, settlement, basis) > 0) previous = addMonths(previous, -step);
  const next = addMonths(previous, step);
  const months = (maturity.year - previous.year) * 12 + maturity.month - previous.month;
  return { previous, next, count: Math.round((months * frequency) / 12) };
}

/** What the COUP* functions need for one bond. */
export interface CouponDays {
  period: CouponPeriod;
  /** Days in the coupon period holding settlement (COUPDAYS). */
  days: number;
  /** Days from its start to settlement (COUPDAYBS). */
  daysBefore: number;
  /** Days from settlement to the next coupon (COUPDAYSNC). */
  daysAfter: number;
}

export function couponDays(
  settlementSerial: number,
  maturitySerial: number,
  frequency: Frequency,
  basis: Basis,
  system: DateSystem,
): CouponDays {
  const settlement = bondDate(settlementSerial, system);
  const maturity = bondDate(maturitySerial, system);
  const period = couponPeriod(settlement, maturity, frequency, basis);
  const days =
    basis === 1
      ? daysBetween(period.previous, period.next, basis, system)
      : basisYearDays(basis) / frequency;
  const daysBefore = daysBetween(period.previous, settlement, basis, system);
  const daysAfter = thirtyDay(basis)
    ? days - daysBefore
    : daysBetween(settlement, period.next, basis, system);
  return { period, days, daysBefore, daysAfter };
}
