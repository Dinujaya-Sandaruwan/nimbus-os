/**
 * Writes a date with a Moment format string, the language Obsidian's daily notes
 * and templates use. Only the tokens people put in file names and templates.
 */

const MONTHS = [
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
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (value: number, width = 2) => String(value).padStart(width, '0');

function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  return `${value}${['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'}`;
}

function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((today - start) / 86_400_000) + 1;
}

/** ISO weeks start on Monday, and week 1 is the one with the year's first Thursday. */
function isoWeek(date: Date): { year: number; week: number } {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const year = day.getUTCFullYear();
  const week = Math.ceil(((day.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return { year, week };
}

const TOKENS: Record<string, (date: Date) => string> = {
  YYYY: (d) => String(d.getFullYear()),
  YY: (d) => pad(d.getFullYear() % 100),
  Q: (d) => String(Math.floor(d.getMonth() / 3) + 1),
  MMMM: (d) => MONTHS[d.getMonth()] ?? '',
  MMM: (d) => (MONTHS[d.getMonth()] ?? '').slice(0, 3),
  MM: (d) => pad(d.getMonth() + 1),
  M: (d) => String(d.getMonth() + 1),
  DDDD: (d) => pad(dayOfYear(d), 3),
  DDD: (d) => String(dayOfYear(d)),
  DD: (d) => pad(d.getDate()),
  Do: (d) => ordinal(d.getDate()),
  D: (d) => String(d.getDate()),
  dddd: (d) => DAYS[d.getDay()] ?? '',
  ddd: (d) => (DAYS[d.getDay()] ?? '').slice(0, 3),
  dd: (d) => (DAYS[d.getDay()] ?? '').slice(0, 2),
  d: (d) => String(d.getDay()),
  E: (d) => String(d.getDay() || 7),
  GGGG: (d) => String(isoWeek(d).year),
  gggg: (d) => String(isoWeek(d).year),
  WW: (d) => pad(isoWeek(d).week),
  ww: (d) => pad(isoWeek(d).week),
  W: (d) => String(isoWeek(d).week),
  w: (d) => String(isoWeek(d).week),
  HH: (d) => pad(d.getHours()),
  H: (d) => String(d.getHours()),
  hh: (d) => pad(d.getHours() % 12 || 12),
  h: (d) => String(d.getHours() % 12 || 12),
  mm: (d) => pad(d.getMinutes()),
  m: (d) => String(d.getMinutes()),
  ss: (d) => pad(d.getSeconds()),
  s: (d) => String(d.getSeconds()),
  A: (d) => (d.getHours() < 12 ? 'AM' : 'PM'),
  a: (d) => (d.getHours() < 12 ? 'am' : 'pm'),
};

/** Longest first, so MMMM isn't read as MM twice; [brackets] are literal text. */
const PATTERN = new RegExp(
  `\\[([^\\]]*)\\]|${Object.keys(TOKENS)
    .sort((a, b) => b.length - a.length)
    .join('|')}`,
  'g',
);

export function formatMoment(date: Date, format: string): string {
  return format.replace(
    PATTERN,
    (token, literal: string | undefined) => literal ?? TOKENS[token]?.(date) ?? token,
  );
}
