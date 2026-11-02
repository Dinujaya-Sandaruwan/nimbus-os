import { type DateSystem, dateToSerial, daysInMonth, MONTH_NAMES } from './dates';

/** A date or time read from typed text, with the format Excel gives it. */
export interface TypedDateTime {
  serial: number;
  format: string;
  /** Holds a calendar date, so it can't take a time over 24 hours. */
  date: boolean;
}

/** Today's year, which a typed date without one falls in. */
export interface TypedToday {
  year: number;
}

/** Two-digit years 00 to 29 are 2000 to 2029, 30 to 99 are 1930 to 1999. */
function fullYear(text: string): number | undefined {
  if (text.length === 1 || text.length === 2) {
    const year = Number(text);
    return year < 30 ? 2000 + year : 1900 + year;
  }
  if (text.length === 4) {
    const year = Number(text);
    return year >= 1900 ? year : undefined;
  }
  return undefined;
}

function monthNamed(text: string): number | undefined {
  const lower = text.toLowerCase();
  if (lower.length < 3) return undefined;
  const index = MONTH_NAMES.findIndex((name) => {
    const full = name.toLowerCase();
    return (
      full === lower || full.slice(0, 3) === lower || (lower === 'sept' && full === 'september')
    );
  });
  return index < 0 ? undefined : index + 1;
}

function isDay(year: number, month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

function dated(
  year: number,
  month: number,
  day: number,
  format: string,
  system: DateSystem,
): TypedDateTime | undefined {
  if (!isDay(year, month, day)) return undefined;
  const serial = dateToSerial(year, month, day, system);
  return serial === undefined ? undefined : { serial, format, date: true };
}

const NUMERIC_DATE = /^(\d{1,4})([/-])(\d{1,4})(?:\2(\d{1,4}))?$/;
const DIGITS = /^\d{1,4}$/;

/**
 * A date as en-US Excel reads one typed: 3/14/2012, 3-14-12, 2012-03-14,
 * 3/14, 3/2012, 14-Mar, 14 Mar 2012, March 14, 2012 or Mar-12.
 */
export function parseTypedDate(
  text: string,
  today: TypedToday,
  system: DateSystem,
): TypedDateTime | undefined {
  const numeric = NUMERIC_DATE.exec(text);
  if (numeric) {
    const [, first = '', , second = '', third] = numeric;
    const [a, b] = [Number(first), Number(second)];
    if (third !== undefined) {
      if (second.length > 2) return undefined;
      if (first.length === 4) return dated(a, b, Number(third), 'm/d/yyyy', system);
      if (first.length > 2) return undefined;
      const year = fullYear(third);
      return year === undefined ? undefined : dated(year, a, b, 'm/d/yyyy', system);
    }
    if (first.length > 2) return undefined;
    if (isDay(today.year, a, b)) return dated(today.year, a, b, 'd-mmm', system);
    const year = fullYear(second);
    return year === undefined ? undefined : dated(year, a, 1, 'mmm-yy', system);
  }

  const parts = text.split(/[\s,/-]+/).filter(Boolean);
  if (parts.length < 2 || parts.length > 3 || !/^[a-z]/i.test(text.replace(/^\d+[\s/-]+/, ''))) {
    return undefined;
  }
  const [p0 = '', p1 = '', p2] = parts;
  let month: number | undefined;
  let day: string | undefined;
  let yearText: string | undefined;
  if (DIGITS.test(p0) && (month = monthNamed(p1)) !== undefined) {
    // 14-Mar, 14 Mar 2012
    day = p0;
    yearText = p2;
  } else if ((month = monthNamed(p0)) !== undefined && DIGITS.test(p1)) {
    // Mar 14, March 14 2012, Mar-12 (a day if it can be, else a year)
    if (p2 === undefined && !isDay(today.year, month, Number(p1))) yearText = p1;
    else [day, yearText] = [p1, p2];
  } else {
    return undefined;
  }
  if (yearText !== undefined && !DIGITS.test(yearText)) return undefined;
  if (day !== undefined && day.length > 2) return undefined;
  const year = yearText === undefined ? today.year : fullYear(yearText);
  if (year === undefined) return undefined;
  if (day === undefined) return dated(year, month, 1, 'mmm-yy', system);
  return dated(year, month, Number(day), yearText === undefined ? 'd-mmm' : 'd-mmm-yy', system);
}

const CLOCK = /^(\d{1,4})(?::(\d{1,2}))?(?::(\d{1,2}(?:\.\d+)?))?\s*([ap]m?)?$/i;
const MINUTES_SECONDS = /^(\d{1,4}):(\d{1,2}\.\d+)$/;

/**
 * A time as Excel reads one typed: 13:30, 1:30 PM, 1:30:55, 3 pm, 30:55.2
 * (minutes and seconds) or 37:30 (more than a day, shown as [h]:mm:ss).
 */
export function parseTypedTime(text: string): TypedDateTime | undefined {
  const short = MINUTES_SECONDS.exec(text);
  if (short) {
    const [minutes, seconds] = [Number(short[1]), Number(short[2])];
    if (seconds >= 60) return undefined;
    return { serial: (minutes * 60 + seconds) / 86_400, format: 'mm:ss.0', date: false };
  }
  const clock = CLOCK.exec(text);
  if (!clock) return undefined;
  const [, hourText = '', minuteText, secondText, meridiem] = clock;
  if (minuteText === undefined && (secondText !== undefined || !meridiem)) return undefined;
  let hour = Number(hourText);
  const minute = Number(minuteText ?? 0);
  const second = Number(secondText ?? 0);
  if (minute >= 60 || second >= 60) return undefined;
  if (meridiem) {
    if (hour > 12) return undefined;
    hour = (hour % 12) + (meridiem[0]?.toLowerCase() === 'p' ? 12 : 0);
  } else if (hour > 9999) {
    return undefined;
  }
  const serial = (hour * 3600 + minute * 60 + second) / 86_400;
  const withSeconds = secondText !== undefined;
  let format: string;
  if (hour >= 24) format = '[h]:mm:ss';
  else if (meridiem) format = withSeconds ? 'h:mm:ss AM/PM' : 'h:mm AM/PM';
  else format = withSeconds ? 'h:mm:ss' : 'h:mm';
  return { serial, format, date: false };
}

/** A date followed by a time, as 3/14/2012 13:30 or Mar 14 1:30 PM. */
export function parseTypedDateTime(
  text: string,
  today: TypedToday,
  system: DateSystem,
): TypedDateTime | undefined {
  const time = parseTypedTime(text);
  if (time) return time;
  const date = parseTypedDate(text, today, system);
  if (date) return date;
  const split = /^(.*\S)\s+(\d+:\d.*|\d+\s*[ap]m?)$/i.exec(text);
  if (!split) return undefined;
  const [, datePart = '', timePart = ''] = split;
  const day = parseTypedDate(datePart, today, system);
  const clock = parseTypedTime(timePart);
  if (!day || !clock || clock.serial >= 1) return undefined;
  return { serial: day.serial + clock.serial, format: 'm/d/yyyy h:mm', date: true };
}
