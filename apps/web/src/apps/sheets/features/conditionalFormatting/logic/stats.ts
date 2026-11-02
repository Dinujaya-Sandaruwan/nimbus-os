import { rangeContains, type RangeRef } from '../../../shared/model/address';
import { forEachCellIn } from '../../../shared/model/cells';
import type { Cfvo } from '../../../shared/model/conditionalFormat';
import type { Sheet } from '../../../shared/model/sheet';
import type { CellValue } from '../../../shared/model/values';

/**
 * The figures rules that compare a cell with the others it applies to
 * (Top 10, Above Average, duplicates, bars, scales, icons) work from.
 * Only numbers count, as in Excel: text, logicals, errors and blanks are
 * left out, and a cell covered by two of a rule's ranges counts once.
 */

/** Visits the stored cells a list of ranges covers, each once. */
export function forEachRuleCell(
  sheet: Sheet,
  ranges: readonly RangeRef[],
  visit: (value: CellValue, row: number, col: number) => void,
): void {
  ranges.forEach((range, i) => {
    forEachCellIn(sheet, range, (cell, row, col) => {
      if (ranges.slice(0, i).some((earlier) => rangeContains(earlier, row, col))) return;
      visit(cell.value, row, col);
    });
  });
}

/** The numbers in the ranges, lowest first. */
export function numbersIn(sheet: Sheet, ranges: readonly RangeRef[]): number[] {
  const numbers: number[] = [];
  forEachRuleCell(sheet, ranges, (value) => {
    if (typeof value === 'number') numbers.push(value);
  });
  return numbers.sort((a, b) => a - b);
}

/** PERCENTILE.INC of sorted numbers, `p` from 0 to 1. */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return NaN;
  const at = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const low = Math.floor(at);
  const a = sorted[low] ?? NaN;
  const b = sorted[Math.min(low + 1, sorted.length - 1)] ?? a;
  return a + (b - a) * (at - low);
}

export function mean(numbers: readonly number[]): number {
  return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}

/** The population standard deviation (STDEV.P), as Above Average's std dev rules use. */
export function stdDevP(numbers: readonly number[]): number {
  if (numbers.length < 1) return 0;
  const m = mean(numbers);
  return Math.sqrt(numbers.reduce((sum, n) => sum + (n - m) ** 2, 0) / numbers.length);
}

/**
 * Where a threshold sits among sorted numbers, or undefined when it can't
 * be worked out (no numbers, or a formula that doesn't give one).
 * `formula` works out a formula at the rule's first cell.
 */
export function cfvoValue(
  cfvo: Cfvo,
  sorted: readonly number[],
  formula: (text: string) => number | undefined,
): number | undefined {
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  const given = (): number | undefined => {
    const text = (cfvo.value ?? '').trim();
    if (text === '') return undefined;
    const n = Number(text);
    return Number.isFinite(n) ? n : formula(text);
  };
  switch (cfvo.type) {
    case 'min':
      return low;
    case 'max':
      return high;
    case 'autoMin':
      return low === undefined ? undefined : Math.min(0, low);
    case 'autoMax':
      return high === undefined ? undefined : Math.max(0, high);
    case 'num':
    case 'formula':
      return given();
    case 'percent': {
      const p = given();
      if (p === undefined || low === undefined || high === undefined) return undefined;
      return low + ((high - low) * p) / 100;
    }
    case 'percentile': {
      const p = given();
      return p === undefined || !sorted.length ? undefined : percentile(sorted, p / 100);
    }
  }
}
