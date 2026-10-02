import { parseA1, type RangeRef } from '../../../shared/model/address';
import { forEachCellIn } from '../../../shared/model/cells';
import { MAX_OUTLINE_LEVEL } from '../../../shared/model/outline';
import type { Sheet } from '../../../shared/model/sheet';

/**
 * Data > Group > Auto Outline: Excel groups the rows a summary formula
 * adds up directly above it (and the columns directly left of it), each
 * summary of summaries one level further out.
 */

export const NO_OUTLINE = 'Cannot create an outline.';

const REFERENCE = /(?<![\w!.$])(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w(!])/g;

/** The same-sheet ranges a formula refers to; text in quotes and other sheets' references are skipped. */
export function formulaRanges(formula: string): RangeRef[] {
  const bare = formula.replace(/"(?:[^"]|"")*"/g, '""');
  const ranges: RangeRef[] = [];
  for (const match of bare.matchAll(REFERENCE)) {
    const ref = parseA1(match[0]);
    if (ref?.kind === 'area' || ref?.kind === 'cell') ranges.push(ref);
  }
  return ranges;
}

/** Levels from spans, each index one level per span holding it, at most seven. */
function nestLevels(spans: [number, number][]): Map<number, number> {
  const levels = new Map<number, number>();
  for (const [from, to] of spans) {
    for (let index = from; index <= to; index++) {
      levels.set(index, Math.min(MAX_OUTLINE_LEVEL, (levels.get(index) ?? 0) + 1));
    }
  }
  return levels;
}

const key = (from: number, to: number) => `${String(from)}:${String(to)}`;

/** Auto Outline over `range`: the row and column levels, or Excel's complaint when no formula sums anything. */
export function autoOutline(
  sheet: Sheet,
  range: RangeRef,
): { rows: Map<number, number>; cols: Map<number, number> } | { problem: string } {
  const rowSpans = new Map<string, [number, number]>();
  const colSpans = new Map<string, [number, number]>();
  forEachCellIn(sheet, range, (cell, row, col) => {
    if (!cell.formula) return;
    for (const ref of formulaRanges(cell.formula)) {
      if (ref.left === col && ref.right === col && ref.bottom === row - 1 && ref.top >= range.top)
        rowSpans.set(key(ref.top, ref.bottom), [ref.top, ref.bottom]);
      if (ref.top === row && ref.bottom === row && ref.right === col - 1 && ref.left >= range.left)
        colSpans.set(key(ref.left, ref.right), [ref.left, ref.right]);
    }
  });
  if (!rowSpans.size && !colSpans.size) return { problem: NO_OUTLINE };
  return { rows: nestLevels([...rowSpans.values()]), cols: nestLevels([...colSpans.values()]) };
}
