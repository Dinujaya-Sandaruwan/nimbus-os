import { sheetAxes, frozenSize, type SheetAxes } from '../layout/axes';
import {
  cellRange,
  MAX_COLS,
  MAX_ROWS,
  sameRange,
  type CellRef,
  type RangeRef,
} from '../model/address';
import { dataEdge, hasContent, usedRange } from '../model/cells';
import { mergeAt, SHEET_RANGE, type Sheet } from '../model/sheet';

import {
  activeRangeOf,
  cellSelection,
  extendSelection,
  isSingleCell,
  rangeSelection,
  sameSelection,
  stepWithin,
  type Selection,
} from './selection';
import { activeSheetOf, type SheetsStore } from './store';

/**
 * Moving about the sheet from the keyboard, as Excel does: the arrows,
 * Ctrl+arrows to the edge of the data, Home and End keys, paging, and
 * Enter and Tab within a selection. Shift extends the selection instead
 * of moving. Shared so the cell editor can move on after it commits.
 */

/** The keys of a keyboard event that navigation reads. */
export interface NavKeys {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Where a move ends up: the selection, the cell to scroll to and any paging to do first. */
export interface NavResult {
  selection: Selection;
  reveal: CellRef;
  /** Scrolls the sheet by this many pixels before revealing, as paging does. */
  scrollBy?: { x: number; y: number };
}

interface NavContext {
  sheet: Sheet;
  axes: SheetAxes;
  selection: Selection;
  /** The scrolling area's size, which paging moves by. */
  page: { width: number; height: number };
}

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** A cell, or the merged area it's in. */
function areaAt(sheet: Sheet, row: number, col: number): RangeRef {
  return mergeAt(sheet, row, col) ?? cellRange(row, col);
}

/** Selects one cell, or the whole merged area it lands in with its top-left cell active. */
function selectAt(sheet: Sheet, row: number, col: number): Selection {
  const area = areaAt(sheet, row, col);
  return rangeSelection(area, { row: area.top, col: area.left });
}

/** The next shown row or column from `index` going `step`, or `index` at the sheet's edge. */
function shownStep(axes: SheetAxes, vertical: boolean, index: number, step: number): number {
  const axis = vertical ? axes.rows : axes.cols;
  const next = index + step;
  if (next < 0 || next >= axis.count) return index;
  const shown = step > 0 ? axis.nextShown(next) : axis.prevShown(next);
  return (step > 0 ? shown > index : shown < index) ? shown : index;
}

/** One cell along from `from`, leaving the merged area it's in and passing hidden rows and columns. */
function stepFrom(ctx: NavContext, from: CellRef, dRow: number, dCol: number): CellRef {
  const area = areaAt(ctx.sheet, from.row, from.col);
  if (dRow) {
    const edge = dRow > 0 ? area.bottom : area.top;
    return { row: shownStep(ctx.axes, true, edge, dRow), col: from.col };
  }
  const edge = dCol > 0 ? area.right : area.left;
  return { row: from.row, col: shownStep(ctx.axes, false, edge, dCol) };
}

/** Ctrl+arrow from `from`, landing on a shown row or column. */
function edgeFrom(ctx: NavContext, from: CellRef, dRow: number, dCol: number): CellRef {
  const to = dataEdge(ctx.sheet, from.row, from.col, dRow, dCol);
  const rows = ctx.axes.rows;
  const cols = ctx.axes.cols;
  return {
    row: dRow < 0 ? rows.nextShown(to.row) : rows.prevShown(to.row),
    col: dCol < 0 ? cols.nextShown(to.col) : cols.prevShown(to.col),
  };
}

/** The corner of the active range away from the anchor, which Shift moves. */
export function movingCorner(selection: Selection): CellRef {
  const range = activeRangeOf(selection);
  const { anchor } = selection;
  return {
    row: anchor.row <= range.top ? range.bottom : range.top,
    col: anchor.col <= range.left ? range.right : range.left,
  };
}

/** The first cell past the frozen rows and columns, where Ctrl+Home goes. */
function homeCell(ctx: NavContext): CellRef {
  return {
    row: ctx.axes.rows.nextShown(ctx.sheet.freeze?.rows ?? 0),
    col: ctx.axes.cols.nextShown(ctx.sheet.freeze?.cols ?? 0),
  };
}

/** The bottom-right corner of the used range, where Ctrl+End goes. */
function endCell(ctx: NavContext): CellRef {
  const used = usedRange(ctx.sheet);
  if (!used) return homeCell(ctx);
  return { row: used.bottom, col: used.right };
}

/** A page down or up (or across with Alt) from `from`, and how far the sheet scrolls with it. */
function pageFrom(
  ctx: NavContext,
  from: CellRef,
  across: boolean,
  step: number,
): { to: CellRef; by: number } {
  const axis = across ? ctx.axes.cols : ctx.axes.rows;
  const length = Math.max(1, across ? ctx.page.width : ctx.page.height);
  const index = across ? from.col : from.row;
  const pixel = axis.offset(index) + step * length;
  const target = pixel < 0 ? axis.nextShown(0) : axis.indexAt(Math.min(pixel, axis.total - 1));
  const by = axis.offset(target) - axis.offset(index);
  return { to: across ? { row: from.row, col: target } : { row: target, col: from.col }, by };
}

/**
 * The block of filled cells around a cell, as Ctrl+A selects first: it
 * grows while any cell touching it, corners included, holds something.
 */
export function currentRegion(sheet: Sheet, row: number, col: number): RangeRef | undefined {
  const filled = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < MAX_ROWS && c < MAX_COLS && hasContent(sheet.cells.get(r)?.get(c));
  const rowHas = (r: number, left: number, right: number) => {
    const cols = sheet.cells.get(r);
    if (!cols) return false;
    for (const [c, cell] of cols) if (c >= left && c <= right && hasContent(cell)) return true;
    return false;
  };
  const colHas = (c: number, top: number, bottom: number) => {
    for (let r = Math.max(0, top); r <= Math.min(MAX_ROWS - 1, bottom); r++)
      if (filled(r, c)) return true;
    return false;
  };
  const range = cellRange(row, col);
  for (let changed = true; changed;) {
    changed = false;
    while (range.top > 0 && rowHas(range.top - 1, range.left - 1, range.right + 1)) {
      range.top--;
      changed = true;
    }
    while (
      range.bottom < MAX_ROWS - 1 &&
      rowHas(range.bottom + 1, range.left - 1, range.right + 1)
    ) {
      range.bottom++;
      changed = true;
    }
    if (range.left > 0 && colHas(range.left - 1, range.top - 1, range.bottom + 1)) {
      range.left--;
      changed = true;
    }
    if (range.right < MAX_COLS - 1 && colHas(range.right + 1, range.top - 1, range.bottom + 1)) {
      range.right++;
      changed = true;
    }
  }
  const single = range.top === range.bottom && range.left === range.right;
  return single && !filled(row, col) ? undefined : range;
}

/** Ctrl+A: the data around the active cell, then the whole sheet. */
function selectAll(ctx: NavContext): Selection {
  const { active } = ctx.selection;
  const region = currentRegion(ctx.sheet, active.row, active.col);
  const current = activeRangeOf(ctx.selection);
  const whole = { ...SHEET_RANGE };
  const take =
    region && ctx.selection.ranges.length === 1 && !sameRange(current, region) ? region : whole;
  return { ranges: [take], active, activeRange: 0, anchor: { row: take.top, col: take.left } };
}

/** Shift+Space and Ctrl+Space: the active range's whole rows or columns. */
function wholeLines(ctx: NavContext, rows: boolean): Selection {
  const range = activeRangeOf(ctx.selection);
  const take = rows
    ? { top: range.top, bottom: range.bottom, left: 0, right: MAX_COLS - 1 }
    : { top: 0, bottom: MAX_ROWS - 1, left: range.left, right: range.right };
  const ranges = ctx.selection.ranges.slice();
  ranges[ctx.selection.activeRange] = take;
  return {
    ...ctx.selection,
    ranges,
    anchor: { row: take.top, col: take.left },
  };
}

/** Moves the active cell to `to`, or with Shift grows the selection's moving corner there. */
function goTo(ctx: NavContext, to: CellRef, extend: boolean): NavResult {
  if (!extend) {
    const selection = selectAt(ctx.sheet, to.row, to.col);
    return { selection, reveal: selection.active };
  }
  const selection = extendSelection(ctx.selection, to, ctx.sheet.merges);
  return { selection, reveal: to };
}

/** Enter or Tab: down or across, within the selection when it's more than one cell. */
function stepOn(ctx: NavContext, direction: 'down' | 'right', backwards: boolean): NavResult {
  const { selection, sheet } = ctx;
  if (!isSingleCell(selection, sheet.merges)) {
    const next = stepWithin(selection, direction, backwards, sheet.merges);
    return { selection: next, reveal: next.active };
  }
  const sign = backwards ? -1 : 1;
  const to =
    direction === 'down'
      ? stepFrom(ctx, selection.active, sign, 0)
      : stepFrom(ctx, selection.active, 0, sign);
  return goTo(ctx, to, false);
}

/** What a key does to the selection, or null when it isn't a navigation key. */
export function navigation(ctx: NavContext, keys: NavKeys): NavResult | null {
  const mod = keys.ctrlKey || keys.metaKey;
  const { selection } = ctx;
  const extend = keys.shiftKey;
  const from = extend ? movingCorner(selection) : selection.active;
  const arrow = ARROWS[keys.key];
  if (arrow && !keys.altKey) {
    const [dRow, dCol] = arrow;
    const to = mod ? edgeFrom(ctx, from, dRow, dCol) : stepFrom(ctx, from, dRow, dCol);
    return goTo(ctx, to, extend);
  }
  switch (keys.key) {
    case 'Home': {
      const to = mod ? homeCell(ctx) : { row: from.row, col: homeCell(ctx).col };
      return goTo(ctx, to, extend);
    }
    case 'End':
      return mod ? goTo(ctx, endCell(ctx), extend) : null;
    case 'PageDown':
    case 'PageUp': {
      if (mod) return null;
      const step = keys.key === 'PageDown' ? 1 : -1;
      const { to, by } = pageFrom(ctx, from, keys.altKey, step);
      const result = goTo(ctx, to, extend);
      return { ...result, scrollBy: keys.altKey ? { x: by, y: 0 } : { x: 0, y: by } };
    }
    case 'Enter':
      if (mod || keys.altKey) return null;
      return stepOn(ctx, 'down', extend);
    case 'Tab':
      if (mod || keys.altKey) return null;
      return stepOn(ctx, 'right', extend);
    case ' ':
      if (keys.altKey || (!mod && !extend)) return null;
      if (mod && extend) {
        const all = { ...SHEET_RANGE };
        return {
          selection: {
            ranges: [all],
            active: selection.active,
            activeRange: 0,
            anchor: selection.active,
          },
          reveal: selection.active,
        };
      }
      return { selection: wholeLines(ctx, extend), reveal: selection.active };
    case 'a':
    case 'A':
      if (!mod || keys.altKey) return null;
      return { selection: selectAll(ctx), reveal: selection.active };
    case 'Backspace':
      if (!extend || mod) return null;
      return goTo(ctx, selection.active, false);
    default:
      return null;
  }
}

/** The store's sheet and selection as navigation reads them. */
function contextOf(store: SheetsStore): NavContext {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const frozen = frozenSize(sheet, axes);
  return {
    sheet,
    axes,
    selection: state.selection,
    page: {
      width: Math.max(1, state.viewport.width - frozen.width),
      height: Math.max(1, state.viewport.height - frozen.height),
    },
  };
}

/** Applies a move: pages, selects and scrolls the cell it's about into view. */
export function applyNavigation(store: SheetsStore, result: NavResult): void {
  const state = store.getState();
  if (result.scrollBy)
    state.scrollTo(state.scroll.x + result.scrollBy.x, state.scroll.y + result.scrollBy.y);
  if (!sameSelection(state.selection, result.selection))
    state.select(result.selection, { reveal: false });
  store.getState().reveal(result.reveal.row, result.reveal.col);
}

/** Moves the selection for a navigation key; returns whether it was one. */
export function navigateByKey(store: SheetsStore, keys: NavKeys): boolean {
  const ctx = contextOf(store);
  const result = navigation(returnFromTabs(store, ctx, keys), keys);
  if (!result) return false;
  applyNavigation(store, result);
  rememberTabs(store, ctx, keys);
  return true;
}

/** Where a run of Tabs began and ended, for the Enter that finishes the row. */
interface TabRun {
  sheetId: number;
  startCol: number;
  row: number;
  col: number;
}

const tabRuns = new WeakMap<SheetsStore, TabRun>();

const isPlain = (keys: NavKeys) => !keys.ctrlKey && !keys.metaKey && !keys.altKey;

function liveRun(store: SheetsStore, ctx: NavContext): TabRun | undefined {
  const run = tabRuns.get(store);
  const { row, col } = ctx.selection.active;
  return run?.sheetId === ctx.sheet.id && run.row === row && run.col === col ? run : undefined;
}

/**
 * Enter after a run of Tabs goes down from the column the run began in, so a
 * row typed across brings the next row back to its first column. Enter
 * still moves as it always does, just from that column.
 */
function returnFromTabs(store: SheetsStore, ctx: NavContext, keys: NavKeys): NavContext {
  if (keys.key !== 'Enter' || keys.shiftKey || !isPlain(keys)) return ctx;
  if (!isSingleCell(ctx.selection)) return ctx;
  const run = liveRun(store, ctx);
  if (!run) return ctx;
  return { ...ctx, selection: cellSelection(run.row, run.startCol) };
}

function rememberTabs(store: SheetsStore, ctx: NavContext, keys: NavKeys): void {
  if (keys.key !== 'Tab' || !isPlain(keys) || !isSingleCell(ctx.selection)) {
    tabRuns.delete(store);
    return;
  }
  const startCol = liveRun(store, ctx)?.startCol ?? ctx.selection.active.col;
  const { row, col } = store.getState().selection.active;
  tabRuns.set(store, { sheetId: ctx.sheet.id, startCol, row, col });
}

/** Selects the cell (or merged area) at `cell`, or extends to it with `extend`. */
export function selectCell(store: SheetsStore, cell: CellRef, extend = false): void {
  const ctx = contextOf(store);
  applyNavigation(store, goTo(ctx, cell, extend));
}

/**
 * Where a navigation key takes `selection` on the sheet showing, without
 * selecting it, as Point mode moves the reference it's typing in.
 */
export function navigationFrom(
  store: SheetsStore,
  selection: Selection,
  keys: NavKeys,
): NavResult | null {
  return navigation({ ...contextOf(store), selection }, keys);
}
