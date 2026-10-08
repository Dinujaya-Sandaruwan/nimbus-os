import { formatKind } from '../../shared/format/formatCode';
import { weekday } from '../../shared/format/dates';
import { MAX_COLS, MAX_ROWS, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle, type StyleTable } from '../../shared/model/styles';
import type { Tx } from '../../shared/store/tx';

import { autoFill, writeItem } from './fill';
import { addMonths, linearAt } from './series';

/** The Series dialog's choices. */
export interface SeriesOptions {
  /** Rows: each row of the selection is a series across; Columns: each column one down. */
  axis: 'rows' | 'cols';
  type: 'linear' | 'growth' | 'date' | 'auto';
  unit: 'day' | 'weekday' | 'month' | 'year';
  step: number;
  /** Where the series ends; filling stops before a value past it. */
  stop?: number;
  /** Fits a line (or growth curve) to the values there, which it replaces, ignoring the step. */
  trend: boolean;
}

/**
 * The Series dialog's starting choices for a selection, as Excel's: down
 * the columns when it is taller than wide, by date when its first cell
 * shows one, a step of 1 and no stop.
 */
export function defaultSeriesOptions(
  sheet: Sheet,
  styles: StyleTable,
  range: RangeRef,
): SeriesOptions {
  const tall = range.bottom - range.top > range.right - range.left;
  const numFmt = getStyle(styles, styleIdAt(sheet, range.top, range.left)).numFmt;
  const date = formatKind(numFmt) === 'date';
  return {
    axis: tall ? 'cols' : 'rows',
    type: date ? 'date' : 'linear',
    unit: 'day',
    step: 1,
    trend: false,
  };
}

/** A date serial moved `days` working days, Saturdays and Sundays passed over. */
export function addWeekdays(serial: number, days: number): number {
  let at = serial;
  const way = Math.sign(days);
  for (let left = Math.abs(Math.trunc(days)); left > 0;) {
    at += way;
    const day = weekday(at);
    if (day !== 0 && day !== 6) left--;
  }
  return at;
}

/** The i-th value of a stepped series from `start`. */
function steppedAt(start: number, i: number, options: SeriesOptions, prev: number): number {
  const { step } = options;
  if (options.type === 'growth') return Number((start * step ** i).toPrecision(15));
  if (options.type !== 'date') return Number((start + step * i).toPrecision(15));
  if (options.unit === 'weekday') return addWeekdays(prev, step);
  if (options.unit === 'month') return addMonths(start, step * i) ?? prev;
  if (options.unit === 'year') return addMonths(start, 12 * step * i) ?? prev;
  return start + step * i;
}

/** Least-squares growth curve through values at 0, 1, 2, ..., as GROWTH: its value at `x`. */
export function growthAt(values: readonly number[], x: number): number {
  if (values.some((v) => v <= 0)) return Number.NaN;
  const logs = values.map((v) => Math.log(v));
  return Number(Math.exp(linearAt(logs, x)).toPrecision(15));
}

function pastStop(value: number, options: SeriesOptions): boolean {
  if (options.stop === undefined) return false;
  const rising = options.type === 'growth' ? options.step >= 1 : options.step >= 0;
  return rising ? value > options.stop : value < options.stop;
}

const isBlank = (sheet: Sheet, row: number, col: number) => {
  const cell = getCell(sheet, row, col);
  return cell?.formula === undefined && (cell?.value ?? null) === null;
};

/**
 * Home > Fill > Series: fills each row or column of `range` with a
 * series from its first cell, or with AutoFill from its first filled
 * cells. A single cell runs on until the stop value. Gives the cells it
 * filled, so the selection can grow to them.
 */
export function fillSeries(
  tx: Tx,
  sheet: Sheet,
  range: RangeRef,
  options: SeriesOptions,
): RangeRef {
  const down = options.axis === 'cols';
  const [crossFirst, crossLast] = down ? [range.left, range.right] : [range.top, range.bottom];
  const first = down ? range.top : range.left;
  const limit = down ? MAX_ROWS : MAX_COLS;
  let last = down ? range.bottom : range.right;
  const single = last === first;
  if (single && options.stop === undefined) return range;
  const stalls =
    options.type === 'growth' ? options.step === 1 || options.step === 0 : options.step === 0;
  if (single && stalls && !options.trend) return range;
  let reached = last;

  for (let cross = crossFirst; cross <= crossLast; cross++) {
    const place = (at: number) => (down ? { row: at, col: cross } : { row: cross, col: at });
    const blank = (at: number) => {
      const { row, col } = place(at);
      return isBlank(sheet, row, col);
    };
    if (blank(first)) continue;

    let filled = first + 1;
    while (filled <= last && !blank(filled)) filled++;
    const known = filled - first;

    if (options.type === 'auto') {
      if (filled > last) continue;
      const source = down
        ? { top: first, bottom: filled - 1, left: cross, right: cross }
        : { left: first, right: filled - 1, top: cross, bottom: cross };
      autoFill(tx, sheet, source, down ? 'down' : 'right', last - filled + 1, 'auto');
      continue;
    }

    const start = getCell(sheet, place(first).row, place(first).col)?.value;
    if (typeof start !== 'number') continue;

    if (options.trend && options.type !== 'date') {
      const values: number[] = [];
      for (let at = first; at < filled; at++) {
        const value = getCell(sheet, place(at).row, place(at).col)?.value;
        if (typeof value === 'number') values.push(value);
      }
      if (known < 2) continue;
      for (let at = first; at <= last; at++) {
        const i = at - first;
        const value = options.type === 'growth' ? growthAt(values, i) : linearAt(values, i);
        if (!Number.isFinite(value)) continue;
        writeItem(tx, sheet, { from: 0, value }, place(Math.min(at, filled - 1)), place(at));
      }
      continue;
    }

    let prev = start;
    const end = single ? limit - 1 : last;
    for (let at = first + 1; at <= end; at++) {
      const value = steppedAt(start, at - first, options, prev);
      if (!Number.isFinite(value) || pastStop(value, options)) break;
      writeItem(tx, sheet, { from: 0, value }, place(first), place(at));
      prev = value;
      reached = Math.max(reached, at);
    }
  }
  if (!single) return range;
  last = reached;
  return down ? { ...range, bottom: last } : { ...range, right: last };
}
