import { daysInMonth, serialToDate, dateToSerial } from '../../shared/format/dates';
import type { CellValue } from '../../shared/model/values';

import { FILL_LISTS, findInLists, inCaseOf } from './lists';

/**
 * AutoFill's rules for extending a line of cells, as Excel's fill handle
 * does. The cells split into runs of one kind (numbers, dates, text with
 * a number in it, day or month names, anything else), and the pattern of
 * runs repeats: each run carries on its own series, so `1, 2, x` fills
 * `3, 4, x, 5, 6, x`. Numbers follow their straight-line trend, dates
 * step by days, months or years, text steps its number, names step
 * through their list, and anything else (formulas too) is copied.
 */

/** A cell along the line being extended. */
export interface Source {
  value: CellValue;
  /** Formulas are copied, references shifting. */
  formula?: string;
  /** Whether its number format shows a date. */
  date?: boolean;
}

/**
 * What goes in one cell filled: a copy of source `from` (formula and
 * all), or `value` in place of its contents. Either way it takes the
 * formatting of source `from`.
 */
export interface FillItem {
  from: number;
  value?: CellValue;
}

/**
 * How cells fill: `auto` as the fill handle does (a lone number copies),
 * `series` as Fill Series does (a lone number counts up), or `copy`.
 */
export type FillMode = 'auto' | 'series' | 'copy';

type Run =
  | { kind: 'number'; start: number; values: number[]; date: boolean }
  | {
      kind: 'text';
      start: number;
      numbers: number[];
      prefix: string;
      suffix: string;
      width: number;
    }
  | { kind: 'list'; start: number; list: number; indices: number[]; like: string }
  | { kind: 'copy'; start: number; length: number };

const runLength = (run: Run): number =>
  run.kind === 'number'
    ? run.values.length
    : run.kind === 'text'
      ? run.numbers.length
      : run.kind === 'list'
        ? run.indices.length
        : run.length;

/** Text with a whole number at its end, as `Item 3`, or at its start, as `3rd`. */
function splitNumber(text: string) {
  const end = /^(.*?)(\d+)$/.exec(text);
  if (end) return { prefix: end[1] ?? '', digits: end[2] ?? '', suffix: '' };
  const start = /^(\d+)(\D.*)$/.exec(text);
  if (start) return { prefix: '', digits: start[1] ?? '', suffix: start[2] ?? '' };
  return undefined;
}

const ORDINAL = /^(st|nd|rd|th)$/i;
/** Stands in for an ordinal ending, so 1st, 2nd and 3rd make one run. */
const ORDINAL_MARK = '\u0000ordinal';

/** The English ordinal ending for a number: 1st, 2nd, 3rd, 4th, 11th. */
function ordinalOf(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}

function runsOf(sources: readonly Source[], mode: FillMode): Run[] {
  const runs: Run[] = [];
  sources.forEach((source, index) => {
    const last = runs.at(-1);
    const { value } = source;
    if (mode === 'copy' || source.formula !== undefined) {
      if (last?.kind === 'copy') last.length++;
      else runs.push({ kind: 'copy', start: index, length: 1 });
      return;
    }
    if (typeof value === 'number') {
      const date = source.date ?? false;
      if (last?.kind === 'number' && last.date === date) last.values.push(value);
      else runs.push({ kind: 'number', start: index, values: [value], date });
      return;
    }
    if (typeof value === 'string') {
      const found = findInLists(value);
      if (found) {
        if (last?.kind === 'list' && last.list === found.list) last.indices.push(found.index);
        else
          runs.push({
            kind: 'list',
            start: index,
            list: found.list,
            indices: [found.index],
            like: value,
          });
        return;
      }
      const parts = splitNumber(value);
      if (parts) {
        const number = Number(parts.digits);
        const suffix = ORDINAL.test(parts.suffix) ? ORDINAL_MARK : parts.suffix;
        if (last?.kind === 'text' && last.prefix === parts.prefix && last.suffix === suffix)
          last.numbers.push(number);
        else
          runs.push({
            kind: 'text',
            start: index,
            numbers: [number],
            prefix: parts.prefix,
            suffix,
            width: parts.digits.startsWith('0') ? parts.digits.length : 0,
          });
        return;
      }
    }
    if (last?.kind === 'copy') last.length++;
    else runs.push({ kind: 'copy', start: index, length: 1 });
  });
  return runs;
}

/** The least-squares straight line through values at 0, 1, 2, ...: its value at `x`. */
export function linearAt(values: readonly number[], x: number): number {
  const n = values.length;
  if (n === 1) return (values[0] ?? 0) + x;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, v) => sum + v, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    num += (i - meanX) * (v - meanY);
    den += (i - meanX) ** 2;
  });
  const slope = num / den;
  // Keep exact steps exact: 0.1, 0.2 should give 0.3, not 0.30000000000000004.
  return Number((meanY + slope * (x - meanX)).toPrecision(15));
}

/** Adds months to a date serial as EDATE does, the day kept or brought back to the month's end. */
export function addMonths(serial: number, months: number): number | undefined {
  const date = serialToDate(serial);
  if (!date) return undefined;
  const total = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  const whole = dateToSerial(year, month, day);
  return whole === undefined ? undefined : whole + (serial - Math.floor(serial));
}

/** A run of dates a whole number of months apart, on the same day: that step. */
function monthStep(values: readonly number[]): number | undefined {
  if (values.length < 2) return undefined;
  const dates = values.map((value) => serialToDate(value));
  const first = dates[0];
  if (!first || dates.some((date) => date?.day !== first.day)) return undefined;
  const months = dates.map((date) => (date ? date.year * 12 + date.month : 0));
  const step = (months[1] ?? 0) - (months[0] ?? 0);
  if (step === 0) return undefined;
  return months.every((m, i) => m - (months[0] ?? 0) === step * i) ? step : undefined;
}

function numberAt(
  run: Extract<Run, { kind: 'number' }>,
  x: number,
  mode: FillMode,
  alone: boolean,
): number {
  const { values } = run;
  const first = values[0] ?? 0;
  if (values.length === 1) {
    // A number on its own copies, but a date steps a day, and a number
    // beside other kinds of cell steps one each time the pattern repeats.
    return run.date || mode === 'series' || !alone ? first + x : first;
  }
  if (run.date) {
    const months = monthStep(values);
    if (months !== undefined) return addMonths(first, months * x) ?? first;
  }
  return linearAt(values, x);
}

function textAt(run: Extract<Run, { kind: 'text' }>, x: number): string {
  let number = Math.round(linearAt(run.numbers, x));
  // Quarters go round: Q1, Q2, Q3, Q4, Q1.
  if (/^(q|qtr|quarter)\s?$/i.test(run.prefix) && run.numbers.every((n) => n >= 1 && n <= 4))
    number = ((((number - 1) % 4) + 4) % 4) + 1;
  const digits = String(Math.abs(number)).padStart(run.width, '0');
  const suffix = run.suffix === ORDINAL_MARK ? ordinalOf(Math.abs(number)) : run.suffix;
  return `${run.prefix}${digits}${suffix}`;
}

function listAt(run: Extract<Run, { kind: 'list' }>, x: number): string {
  const list = FILL_LISTS[run.list] ?? [];
  const { indices } = run;
  const first = indices[0] ?? 0;
  const step = indices.length > 1 ? ((indices[1] ?? 0) - first) % list.length : 1;
  const index = (((first + step * x) % list.length) + list.length) % list.length;
  return inCaseOf(list[index] ?? '', run.like);
}

/**
 * What the cell `offset` places from the first source gets, filling past
 * the sources (offset at least their count) or before them (negative).
 */
export function fillAt(
  sources: readonly Source[],
  offset: number,
  mode: FillMode = 'auto',
  runs: readonly Run[] = runsOf(sources, mode),
): FillItem {
  const n = sources.length;
  const period = Math.floor(offset / n);
  const at = offset - period * n;
  const run = [...runs].reverse().find((each) => each.start <= at);
  if (!run || run.kind === 'copy') return { from: at };
  const length = runLength(run);
  const x = period * length + (at - run.start);
  if (run.kind === 'number')
    return { from: at, value: numberAt(run, x, mode, sources.length === 1) };
  if (run.kind === 'text') return { from: at, value: textAt(run, x) };
  return { from: at, value: listAt(run, x) };
}

/**
 * The cells filled `count` past a line of sources, or before it when
 * `backward` (nearest first either way).
 */
export function extendLine(
  sources: readonly Source[],
  count: number,
  backward = false,
  mode: FillMode = 'auto',
): FillItem[] {
  const runs = runsOf(sources, mode);
  const items: FillItem[] = [];
  for (let i = 0; i < count; i++)
    items.push(fillAt(sources, backward ? -1 - i : sources.length + i, mode, runs));
  return items;
}
