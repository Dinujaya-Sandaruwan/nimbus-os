/**
 * Data > Outline: rows and columns grouped under a summary row or column,
 * up to seven levels deep. Kept as `.xlsx` keeps it: a level on each row
 * and column, and a collapsed flag on the summary row or column whose
 * detail is hidden (the hiding itself is the sheet's hidden rows and
 * columns).
 */

/** Excel's deepest outline level. */
export const MAX_OUTLINE_LEVEL = 7;

export interface Outline {
  /** Each grouped row's level, 1 to 7; rows not in it are level 0. */
  rows: Map<number, number>;
  cols: Map<number, number>;
  /** Summary rows whose detail is collapsed. */
  collapsedRows: Set<number>;
  collapsedCols: Set<number>;
  /** Summary rows below their detail (Excel's default), or above it. */
  summaryBelow: boolean;
  /** Summary columns right of their detail (Excel's default), or left of it. */
  summaryRight: boolean;
}

export function createOutline(): Outline {
  return {
    rows: new Map(),
    cols: new Map(),
    collapsedRows: new Set(),
    collapsedCols: new Set(),
    summaryBelow: true,
    summaryRight: true,
  };
}

/** The deepest level among rows (`'rows'`) or columns, 0 for none. */
export function outlineDepth(outline: Outline | undefined, axis: 'rows' | 'cols'): number {
  let depth = 0;
  for (const level of outline?.[axis].values() ?? []) depth = Math.max(depth, level);
  return depth;
}
