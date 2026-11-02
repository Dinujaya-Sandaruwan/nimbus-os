/**
 * Excel's date serial numbers. A date is the count of days since the start of
 * the workbook's date system and a time is the fraction of a day, so
 * 44927.5 is noon on 1 January 2023.
 *
 * In the 1900 system, serial 1 is 1 January 1900 and serial 60 is the
 * 29 February 1900 that never was: Lotus 1-2-3 treated 1900 as a leap year
 * and Excel kept the bug so files would agree. Serial 0 shows as 1900-01-00.
 * In the 1904 system (old Mac workbooks), serial 0 is 1 January 1904.
 *
 * Everything here is plain calendar arithmetic, with no time zones.
 */

/** Which day serial 0 counts from: 1900 (Excel's default) or 1904. */
export type DateSystem = 1900 | 1904;

/** A calendar date and time of day, as Excel reads a serial number. */
export interface DateTimeParts {
  year: number;
  /** 1 to 12. */
  month: number;
  /** 1 to 31; 0 only for serial 0 in the 1900 system (1900-01-00). */
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

/** The last serial Excel shows as a date: 31 December 9999 (1900 system). */
export const MAX_DATE_SERIAL = 2958465;

/** Serial 0 of the 1904 system is serial 1462 of the 1900 system. */
export const DATE_1904_OFFSET = 1462;

export const MONTH_NAMES = [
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
] as const;

/** Day names from Sunday, as WEEKDAY's default numbering starts. */
export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MS_PER_DAY = 86_400_000;

// Days from 1970-01-01 to a proleptic Gregorian date (Howard Hinnant's
// algorithm), so no Date object and no time zone is involved.
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

function civilFromDays(days: number): { year: number; month: number; day: number } {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

// 1899-12-30: serial 0 for every date from 1 March 1900 on.
const EPOCH_1900 = daysFromCivil(1899, 12, 30);
const EPOCH_1904 = daysFromCivil(1904, 1, 1);

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Days in a month as Excel counts them, with February 1900 holding 29. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) || year === 1900 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * The date a serial number falls on, ignoring the time of day, or undefined
 * when Excel can't show it as a date (negative, or after 31 December 9999).
 */
export function serialToDate(
  serial: number,
  system: DateSystem = 1900,
): { year: number; month: number; day: number } | undefined {
  if (!Number.isFinite(serial)) return undefined;
  const whole = Math.floor(serial);
  if (whole < 0) return undefined;
  let date;
  if (system === 1904) date = civilFromDays(EPOCH_1904 + whole);
  else if (whole === 0) return { year: 1900, month: 1, day: 0 };
  else if (whole === 60) return { year: 1900, month: 2, day: 29 };
  else date = civilFromDays(EPOCH_1900 + whole + (whole < 60 ? 1 : 0));
  return date.year > 9999 ? undefined : date;
}

/**
 * A serial number read as a date and time, rounded to the millisecond as
 * Excel does before showing it. Undefined when it isn't a showable date.
 */
export function serialToParts(
  serial: number,
  system: DateSystem = 1900,
): DateTimeParts | undefined {
  if (!Number.isFinite(serial) || serial < 0) return undefined;
  let whole = Math.floor(serial);
  let ms = Math.round((serial - whole) * MS_PER_DAY);
  if (ms >= MS_PER_DAY) {
    whole += 1;
    ms -= MS_PER_DAY;
  }
  const date = serialToDate(whole, system);
  if (!date) return undefined;
  return { ...date, ...splitDayMs(ms) };
}

/** Milliseconds into a day as hours, minutes, seconds and milliseconds. */
export function splitDayMs(
  ms: number,
): Pick<DateTimeParts, 'hour' | 'minute' | 'second' | 'millisecond'> {
  return {
    hour: Math.floor(ms / 3_600_000),
    minute: Math.floor(ms / 60_000) % 60,
    second: Math.floor(ms / 1000) % 60,
    millisecond: ms % 1000,
  };
}

/**
 * The serial number of a date, normalised as Excel's DATE() does: years 0 to
 * 1899 count from 1900, months past 12 or below 1 roll the year, and days
 * past the month's end or below 1 roll the month (day 0 is the last day of
 * the month before). Undefined where DATE() gives #NUM! (a year outside
 * 0–9999 or a result before serial 0 or after 9999-12-31).
 */
export function dateToSerial(
  year: number,
  month: number,
  day: number,
  system: DateSystem = 1900,
): number | undefined {
  let y = Math.trunc(year);
  const m = Math.trunc(month);
  const d = Math.trunc(day);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return undefined;
  if (y < 0 || y > 9999) return undefined;
  if (y < 1900) y += 1900;
  y += Math.floor((m - 1) / 12);
  const mm = ((((m - 1) % 12) + 12) % 12) + 1;
  let serial: number;
  if (system === 1904) {
    serial = daysFromCivil(y, mm, 1) - EPOCH_1904 + d - 1;
  } else {
    // Count from the first of the month in Excel's calendar, where
    // February 1900 has 29 days, so DATE(1900,3,0) is serial 60.
    const first =
      y === 1900 && mm <= 2 ? (mm === 1 ? 1 : 32) : daysFromCivil(y, mm, 1) - EPOCH_1900;
    serial = first + d - 1;
  }
  const max = system === 1904 ? MAX_DATE_SERIAL - DATE_1904_OFFSET : MAX_DATE_SERIAL;
  return serial < 0 || serial > max ? undefined : serial;
}

/**
 * The fraction of a day a time is, as TIME() returns it: hours, minutes and
 * seconds may overflow into each other and whole days drop off. Undefined
 * where TIME() gives #NUM! (a negative total).
 */
export function timeToSerial(hour: number, minute: number, second: number): number | undefined {
  const total = Math.trunc(hour) * 3600 + Math.trunc(minute) * 60 + Math.trunc(second);
  if (!Number.isFinite(total) || total < 0) return undefined;
  return (total % 86_400) / 86_400;
}

/** The serial number of a date and time; undefined when the date isn't valid. */
export function partsToSerial(parts: DateTimeParts, system: DateSystem = 1900): number | undefined {
  const date = dateToSerial(parts.year, parts.month, parts.day, system);
  if (date === undefined) return undefined;
  const ms = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + parts.millisecond;
  return date + ms / MS_PER_DAY;
}

/**
 * The day of the week, 0 for Sunday to 6 for Saturday, as Excel counts it:
 * in the 1900 system the days before the fictitious 29 February are a day off
 * the real calendar, so serial 1 (1 January 1900) is a Sunday.
 */
export function weekday(serial: number, system: DateSystem = 1900): number {
  const whole = Math.floor(serial);
  const offset = system === 1904 ? 5 : 6;
  return (((whole + offset) % 7) + 7) % 7;
}

/** The day of the year, 1 for 1 January (0 for 1900-01-00). */
export function dayOfYear(serial: number, system: DateSystem = 1900): number | undefined {
  const date = serialToDate(serial, system);
  if (!date) return undefined;
  // 1 January of a showable year always has a serial (1904 starts on it).
  const start = dateToSerial(date.year, 1, 1, system) ?? 0;
  return Math.floor(serial) - start + 1;
}
