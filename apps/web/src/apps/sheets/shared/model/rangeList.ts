import {
  cellName,
  parseA1,
  rangeContains,
  rangeToA1,
  rangesOverlap,
  type RangeRef,
} from './address';

/**
 * Lists of ranges, as conditional formats, data validation and protected
 * ranges apply to: `sqref` in `.xlsx` (`A1:B5 D2`, separated by spaces)
 * and the "Applies to" boxes of Excel's dialogs (`=$A$1:$B$5,$D$2`,
 * separated by commas).
 */

/** A range as `sqref` spells it: `B2`, or `B2:C5`. */
export function sqrefRange(range: RangeRef): string {
  const start = cellName(range.top, range.left);
  return range.top === range.bottom && range.left === range.right
    ? start
    : `${start}:${cellName(range.bottom, range.right)}`;
}

/** The ranges of an `sqref` (`A1:B5 D2`); parts that aren't references are skipped. */
export function parseSqref(sqref: string | null | undefined): RangeRef[] {
  const ranges: RangeRef[] = [];
  for (const part of (sqref ?? '').trim().split(/\s+/)) {
    const ref = part ? parseA1(part.replace(/\$/g, '')) : undefined;
    if (ref) ranges.push({ top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right });
  }
  return ranges;
}

export function formatSqref(ranges: readonly RangeRef[]): string {
  return ranges.map(sqrefRange).join(' ');
}

/** `=$A$1:$B$5,$D$2`, as the Rules Manager's and Name Manager's boxes show ranges. */
export function formatRangeList(ranges: readonly RangeRef[]): string {
  return `=${ranges.map((range) => rangeToA1(range, true)).join(',')}`;
}

/**
 * The ranges a box's text names (`=$A$1:$B$5,$D$2`, `A1 C3`, with or
 * without `=` and `$`), or undefined when any part isn't a reference.
 */
export function parseRangeList(text: string): RangeRef[] | undefined {
  const body = text.trim().replace(/^=/, '').trim();
  if (!body) return undefined;
  const ranges: RangeRef[] = [];
  for (const part of body.split(/\s*[,\s]\s*/)) {
    const ref = parseA1(part);
    if (!ref) return undefined;
    ranges.push({ top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right });
  }
  return ranges;
}

export function rangesContain(ranges: readonly RangeRef[], row: number, col: number): boolean {
  return ranges.some((range) => rangeContains(range, row, col));
}

/** The smallest range holding them all: its top-left is where a rule's formulas are written. */
export function boundsOf(ranges: readonly RangeRef[]): RangeRef | undefined {
  if (!ranges.length) return undefined;
  return ranges.reduce((a, b) => ({
    top: Math.min(a.top, b.top),
    left: Math.min(a.left, b.left),
    bottom: Math.max(a.bottom, b.bottom),
    right: Math.max(a.right, b.right),
  }));
}

/**
 * What is left of `range` once `cut` is taken out: up to four ranges, the
 * full-width bands above and below the cut, then the parts left and right
 * of it. Clearing rules from selected cells splits a rule's ranges so.
 */
export function subtractRange(range: RangeRef, cut: RangeRef): RangeRef[] {
  if (!rangesOverlap(range, cut)) return [range];
  const pieces: RangeRef[] = [];
  if (cut.top > range.top) pieces.push({ ...range, bottom: cut.top - 1 });
  if (cut.bottom < range.bottom) pieces.push({ ...range, top: cut.bottom + 1 });
  const top = Math.max(range.top, cut.top);
  const bottom = Math.min(range.bottom, cut.bottom);
  if (cut.left > range.left) pieces.push({ top, bottom, left: range.left, right: cut.left - 1 });
  if (cut.right < range.right)
    pieces.push({ top, bottom, left: cut.right + 1, right: range.right });
  return pieces;
}

/** `ranges` with every cell of `cuts` taken out. */
export function subtractRanges(ranges: readonly RangeRef[], cuts: readonly RangeRef[]): RangeRef[] {
  let left = [...ranges];
  for (const cut of cuts) left = left.flatMap((range) => subtractRange(range, cut));
  return left;
}

/** Whether two lists cover any cell in common. */
export function rangeListsOverlap(a: readonly RangeRef[], b: readonly RangeRef[]): boolean {
  return a.some((x) => b.some((y) => rangesOverlap(x, y)));
}
