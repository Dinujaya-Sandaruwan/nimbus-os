import {
  boundingRange,
  cellRange,
  MAX_COLS,
  MAX_ROWS,
  rangeContains,
  rangesOverlap,
  rangeWithin,
  sameRange,
  type CellRef,
  type RangeRef,
} from '../model/address';

/**
 * What is selected on a sheet: one or more ranges (several when picked with
 * Ctrl), the active cell inside one of them, which typing goes to, and the
 * anchor that Shift-extending grows the active range from.
 */
export interface Selection {
  /** Never empty. */
  ranges: RangeRef[];
  active: CellRef;
  /** Which of `ranges` holds the active cell; the one Shift extends. */
  activeRange: number;
  /** The corner the active range was started from. */
  anchor: CellRef;
}

/** One cell selected. */
export function cellSelection(row: number, col: number): Selection {
  return {
    ranges: [cellRange(row, col)],
    active: { row, col },
    activeRange: 0,
    anchor: { row, col },
  };
}

/** One range selected, with the active cell (its top-left corner by default) as the anchor. */
export function rangeSelection(range: RangeRef, active?: CellRef): Selection {
  const cell = active ?? { row: range.top, col: range.left };
  return { ranges: [{ ...range }], active: cell, activeRange: 0, anchor: cell };
}

/** The range the active cell is in. */
export function activeRangeOf(selection: Selection): RangeRef {
  return (
    selection.ranges[selection.activeRange] ?? cellRange(selection.active.row, selection.active.col)
  );
}

/**
 * Grows `range` until it holds every merged area it touches, as Excel
 * selects a whole merged cell when a range reaches into it.
 */
export function expandForMerges(range: RangeRef, merges: readonly RangeRef[]): RangeRef {
  let result = range;
  for (let changed = merges.length > 0; changed;) {
    changed = false;
    for (const merge of merges) {
      if (rangesOverlap(result, merge) && !rangeWithin(merge, result)) {
        result = boundingRange(result, merge);
        changed = true;
      }
    }
  }
  return result;
}

/**
 * Shift+click or Shift+arrow: the active range becomes the rectangle from
 * the anchor to `to`, merged areas included; the active cell stays.
 */
export function extendSelection(
  selection: Selection,
  to: CellRef,
  merges: readonly RangeRef[] = [],
): Selection {
  const range = expandForMerges(
    boundingRange(cellRange(selection.anchor.row, selection.anchor.col), cellRange(to.row, to.col)),
    merges,
  );
  const ranges = selection.ranges.slice();
  ranges[selection.activeRange] = range;
  return { ...selection, ranges };
}

/** Ctrl+click: another range, which the active cell moves to. */
export function addSelectionRange(
  selection: Selection,
  range: RangeRef,
  active?: CellRef,
): Selection {
  const cell = active ?? { row: range.top, col: range.left };
  return {
    ranges: [...selection.ranges, { ...range }],
    active: cell,
    activeRange: selection.ranges.length,
    anchor: cell,
  };
}

/** The smallest range holding every selected cell. */
export function selectionBounds(selection: Selection): RangeRef {
  return selection.ranges.reduce(boundingRange);
}

export function isSingleCell(selection: Selection, merges: readonly RangeRef[] = []): boolean {
  if (selection.ranges.length !== 1) return false;
  const range = activeRangeOf(selection);
  if (range.top === range.bottom && range.left === range.right) return true;
  return merges.some(
    (merge) =>
      merge.top === range.top &&
      merge.left === range.left &&
      merge.bottom === range.bottom &&
      merge.right === range.right,
  );
}

export function isSelected(selection: Selection, row: number, col: number): boolean {
  return selection.ranges.some((range) => rangeContains(range, row, col));
}

/** Whether a range spans every row, as a column header click selects. */
export function isWholeColumns(range: RangeRef): boolean {
  return range.top === 0 && range.bottom === MAX_ROWS - 1;
}

/** Whether a range spans every column, as a row header click selects. */
export function isWholeRows(range: RangeRef): boolean {
  return range.left === 0 && range.right === MAX_COLS - 1;
}

/**
 * Enter or Tab inside a selection of more than one cell: the next cell
 * down (Enter) or across (Tab) within the active range, wrapping to the
 * next column or row and then to the next range; backwards with Shift.
 * Cells hidden under a merged area are passed over.
 */
export function stepWithin(
  selection: Selection,
  direction: 'down' | 'right',
  backwards: boolean,
  merges: readonly RangeRef[] = [],
): Selection {
  const step = backwards ? -1 : 1;
  let rangeIndex = selection.activeRange;
  let { row, col } = selection.active;
  const count = selection.ranges.length;
  // Bounded so a selection of only merged cells can't spin forever.
  for (let guard = 0; guard < 100000; guard++) {
    const range = selection.ranges[rangeIndex] ?? activeRangeOf(selection);
    if (direction === 'down') {
      row += step;
      if (row > range.bottom || row < range.top) {
        col += step;
        if (col > range.right || col < range.left) {
          rangeIndex = (rangeIndex + step + count) % count;
          const next = selection.ranges[rangeIndex] ?? range;
          row = backwards ? next.bottom : next.top;
          col = backwards ? next.right : next.left;
        } else row = backwards ? range.bottom : range.top;
      }
    } else {
      col += step;
      if (col > range.right || col < range.left) {
        row += step;
        if (row > range.bottom || row < range.top) {
          rangeIndex = (rangeIndex + step + count) % count;
          const next = selection.ranges[rangeIndex] ?? range;
          row = backwards ? next.bottom : next.top;
          col = backwards ? next.right : next.left;
        } else col = backwards ? range.right : range.left;
      }
    }
    const merge = merges.find((area) => rangeContains(area, row, col));
    if (!merge || (merge.top === row && merge.left === col)) break;
  }
  return { ...selection, active: { row, col }, activeRange: rangeIndex };
}

/** Clamps a cell to the sheet. */
export function clampCell(row: number, col: number): CellRef {
  return {
    row: Math.max(0, Math.min(MAX_ROWS - 1, row)),
    col: Math.max(0, Math.min(MAX_COLS - 1, col)),
  };
}

/** Selections compare equal when they select the same cells with the same active cell. */
export function sameSelection(a: Selection, b: Selection): boolean {
  return (
    a.active.row === b.active.row &&
    a.active.col === b.active.col &&
    a.activeRange === b.activeRange &&
    a.anchor.row === b.anchor.row &&
    a.anchor.col === b.anchor.col &&
    a.ranges.length === b.ranges.length &&
    a.ranges.every((range, i) => {
      const other = b.ranges[i];
      return other ? sameRange(range, other) : false;
    })
  );
}
