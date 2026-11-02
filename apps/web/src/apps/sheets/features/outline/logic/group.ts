import { createOutline, MAX_OUTLINE_LEVEL, type Outline } from '../../../shared/model/outline';
import type { Sheet } from '../../../shared/model/sheet';

/**
 * Data > Outline on one axis, rows or columns: Group and Ungroup, Show and
 * Hide Detail, the level buttons and Clear Outline, as Excel does them.
 * Each works on an `AxisOutline` and hands back a new one; `axisOf` reads
 * one from a sheet and `sheetPatch` turns it back into the fields to store.
 */

export type Axis = 'rows' | 'cols';

export interface AxisOutline {
  /** Each grouped row's (or column's) level, 1 to 7. */
  levels: Map<number, number>;
  /** Summaries whose detail is collapsed. */
  collapsed: Set<number>;
  /** The sheet's hidden rows (or columns). */
  hidden: Set<number>;
  /** Summaries below (or right of) their detail. */
  summaryAfter: boolean;
}

/** One group: a run of rows at `level` or deeper, and the summary row beside it. */
export interface OutlineGroup {
  level: number;
  start: number;
  end: number;
  /** The summary row or column, -1 when a group above its summary starts at row 1. */
  summary: number;
  collapsed: boolean;
}

export const GROUP_TOO_DEEP = 'Cannot group that selection.';

export function axisOf(sheet: Sheet, axis: Axis): AxisOutline {
  const outline = sheet.outline;
  return {
    levels: new Map(outline?.[axis]),
    collapsed: new Set(axis === 'rows' ? outline?.collapsedRows : outline?.collapsedCols),
    hidden: new Set(axis === 'rows' ? sheet.hiddenRows : sheet.hiddenCols),
    summaryAfter: (axis === 'rows' ? outline?.summaryBelow : outline?.summaryRight) ?? true,
  };
}

/** The sheet fields that store `state`: the outline (none when nothing's grouped) and hidden rows or columns. */
export function sheetPatch(
  sheet: Sheet,
  axis: Axis,
  state: AxisOutline,
): Pick<Sheet, 'outline'> & Partial<Pick<Sheet, 'hiddenRows' | 'hiddenCols'>> {
  const outline: Outline = { ...(sheet.outline ?? createOutline()) };
  if (axis === 'rows') {
    outline.rows = state.levels;
    outline.collapsedRows = state.collapsed;
    outline.summaryBelow = state.summaryAfter;
  } else {
    outline.cols = state.levels;
    outline.collapsedCols = state.collapsed;
    outline.summaryRight = state.summaryAfter;
  }
  const empty =
    !outline.rows.size &&
    !outline.cols.size &&
    !outline.collapsedRows.size &&
    !outline.collapsedCols.size &&
    outline.summaryBelow &&
    outline.summaryRight;
  const hidden = axis === 'rows' ? { hiddenRows: state.hidden } : { hiddenCols: state.hidden };
  return { outline: empty ? undefined : outline, ...hidden };
}

const levelOf = (state: AxisOutline, index: number) => state.levels.get(index) ?? 0;

/** Every group on the axis, outermost first, in order. */
export function outlineGroups(state: AxisOutline): OutlineGroup[] {
  const indexes = [...state.levels.keys()].sort((a, b) => a - b);
  let depth = 0;
  for (const level of state.levels.values()) depth = Math.max(depth, level);
  const groups: OutlineGroup[] = [];
  for (let level = 1; level <= depth; level++) {
    let start = -1;
    let previous = -2;
    const close = () => {
      if (start < 0) return;
      const summary = state.summaryAfter ? previous + 1 : start - 1;
      groups.push({
        level,
        start,
        end: previous,
        summary,
        collapsed: state.collapsed.has(summary),
      });
    };
    for (const index of indexes) {
      if (levelOf(state, index) < level) continue;
      if (index !== previous + 1) {
        close();
        start = index;
      }
      previous = index;
    }
    close();
  }
  return groups;
}

/** Group: one level deeper for rows `from` to `to`, or Excel's complaint past level 7. */
export function group(
  state: AxisOutline,
  from: number,
  to: number,
): AxisOutline | { problem: string } {
  const levels = new Map(state.levels);
  for (let index = from; index <= to; index++) {
    const level = levelOf(state, index) + 1;
    if (level > MAX_OUTLINE_LEVEL) return { problem: GROUP_TOO_DEEP };
    levels.set(index, level);
  }
  return { ...state, levels };
}

/**
 * Ungroup: one level shallower for rows `from` to `to`. Rows leaving a
 * collapsed group are shown again, as Excel shows them.
 */
export function ungroup(state: AxisOutline, from: number, to: number): AxisOutline {
  const levels = new Map(state.levels);
  const hidden = new Set(state.hidden);
  const collapsed = new Set(state.collapsed);
  const before = outlineGroups(state);
  for (let index = from; index <= to; index++) {
    const level = levelOf(state, index);
    if (level === 0) continue;
    if (level === 1) levels.delete(index);
    else levels.set(index, level - 1);
    const inCollapsed = before.some(
      (item) => item.collapsed && item.level === level && index >= item.start && index <= item.end,
    );
    if (inCollapsed) hidden.delete(index);
  }
  const after = outlineGroups({ ...state, levels });
  for (const item of before) {
    if (!after.some((other) => other.summary === item.summary)) collapsed.delete(item.summary);
  }
  return { ...state, levels, hidden, collapsed };
}

/** The group Show or Hide Detail acts on for row `index`: the innermost holding it, else the one it sums. */
function groupFor(state: AxisOutline, index: number): OutlineGroup | undefined {
  const groups = outlineGroups(state);
  const holding = groups.filter((item) => index >= item.start && index <= item.end);
  return holding.at(-1) ?? groups.filter((item) => item.summary === index).at(-1);
}

function collapse(state: AxisOutline, target: OutlineGroup): AxisOutline {
  const hidden = new Set(state.hidden);
  for (let index = target.start; index <= target.end; index++) hidden.add(index);
  return { ...state, hidden, collapsed: new Set(state.collapsed).add(target.summary) };
}

function expand(state: AxisOutline, target: OutlineGroup): AxisOutline {
  const collapsed = new Set(state.collapsed);
  collapsed.delete(target.summary);
  const hidden = new Set(state.hidden);
  for (let index = target.start; index <= target.end; index++) hidden.delete(index);
  // Groups inside that stay collapsed keep their detail hidden.
  const inner = outlineGroups({ ...state, collapsed }).filter(
    (item) =>
      item.collapsed &&
      item.level > target.level &&
      item.start >= target.start &&
      item.end <= target.end,
  );
  for (const item of inner) {
    for (let index = item.start; index <= item.end; index++) hidden.add(index);
  }
  return { ...state, hidden, collapsed };
}

/** Hide Detail (the − button): collapse the group at row `index`. */
export function hideDetail(state: AxisOutline, index: number): AxisOutline {
  const target = groupFor(state, index);
  return target ? collapse(state, target) : state;
}

/** Show Detail (the + button): expand the collapsed group summed at row `index`, or holding it. */
export function showDetail(state: AxisOutline, index: number): AxisOutline {
  const groups = outlineGroups(state);
  const target =
    groups.filter((item) => item.summary === index && item.collapsed).at(-1) ??
    groups.filter((item) => item.collapsed && index >= item.start && index <= item.end).at(-1);
  return target ? expand(state, target) : state;
}

/** The + or − button beside a group's summary. */
export function toggleGroup(state: AxisOutline, target: OutlineGroup): AxisOutline {
  return target.collapsed ? expand(state, target) : collapse(state, target);
}

/** A level button (1 to depth + 1): show rows above `level`, collapsing every group at it or deeper. */
export function showLevel(state: AxisOutline, level: number): AxisOutline {
  const hidden = new Set(state.hidden);
  const collapsed = new Set(state.collapsed);
  for (const item of outlineGroups(state)) {
    if (item.level >= level) collapsed.add(item.summary);
    else collapsed.delete(item.summary);
  }
  for (const [index, rowLevel] of state.levels) {
    if (rowLevel >= level) hidden.add(index);
    else hidden.delete(index);
  }
  return { ...state, hidden, collapsed };
}

/** Clear Outline: no more groups; rows already hidden stay hidden, as in Excel. */
export function clearOutline(state: AxisOutline): AxisOutline {
  return { ...state, levels: new Map(), collapsed: new Set() };
}
