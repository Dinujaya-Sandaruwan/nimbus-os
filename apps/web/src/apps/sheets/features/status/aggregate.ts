import type { RangeRef } from '../../shared/model/address';
import { forEachCellIn } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';

/**
 * The figures the status bar shows for a selection, as Excel's: how many
 * cells hold something, how many hold numbers, and the numbers' sum,
 * average, smallest and largest.
 */
export interface Aggregate {
  count: number;
  numbers: number;
  sum: number;
  min: number;
  max: number;
}

/** The figures for the selected ranges; a cell in two ranges counts once. */
export function aggregate(sheet: Sheet, ranges: readonly RangeRef[]): Aggregate {
  const result: Aggregate = { count: 0, numbers: 0, sum: 0, min: Infinity, max: -Infinity };
  const seen = ranges.length > 1 ? new Set<number>() : null;
  for (const range of ranges)
    forEachCellIn(sheet, range, (cell, row, col) => {
      if (cell.value === null && cell.formula === undefined) return;
      if (seen) {
        const key = row * 16384 + col;
        if (seen.has(key)) return;
        seen.add(key);
      }
      result.count++;
      if (typeof cell.value !== 'number') return;
      result.numbers++;
      result.sum += cell.value;
      if (cell.value < result.min) result.min = cell.value;
      if (cell.value > result.max) result.max = cell.value;
    });
  return result;
}

/** The figures the status bar can show, in its order, by the names its menu gives them. */
export const FIGURES = [
  { id: 'average', label: 'Average' },
  { id: 'count', label: 'Count' },
  { id: 'numbers', label: 'Numerical Count' },
  { id: 'min', label: 'Minimum' },
  { id: 'max', label: 'Maximum' },
  { id: 'sum', label: 'Sum' },
] as const;

export type FigureId = (typeof FIGURES)[number]['id'];

/** Excel shows Average, Count and Sum until the menu says otherwise. */
export const DEFAULT_FIGURES: ReadonlySet<FigureId> = new Set(['average', 'count', 'sum']);

/**
 * A figure's value, or undefined when Excel leaves it out: everything
 * until two cells hold something, and the arithmetic until one holds a number.
 */
export function figureValue(figures: Aggregate, id: FigureId): number | undefined {
  if (figures.count < 2) return undefined;
  if (id === 'count') return figures.count;
  if (id === 'numbers') return figures.numbers;
  if (figures.numbers === 0) return undefined;
  if (id === 'sum') return figures.sum;
  if (id === 'average') return figures.sum / figures.numbers;
  return id === 'min' ? figures.min : figures.max;
}
