import { cellRange, type RangeRef } from '../../shared/model/address';
import { createOutline } from '../../shared/model/outline';
import type { Sheet } from '../../shared/model/sheet';
import { showAlert } from '../../shared/store/alert';
import { currentRegion } from '../../shared/store/navigate';
import { isWholeColumns, isWholeRows, rangeSelection } from '../../shared/store/selection';
import { MULTIPLE_RANGES, shift } from '../../shared/store/shifting';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { sheetOf, type Tx } from '../../shared/store/tx';

import type { OutlineDirection } from './components/OutlineSettingsDialog';
import type { SubtotalChoice } from './components/SubtotalDialog';
import { autoOutline } from './logic/auto';
import {
  axisOf,
  clearOutline,
  group,
  hideDetail,
  sheetPatch,
  showDetail,
  showLevel,
  toggleGroup,
  ungroup,
  type Axis,
  type AxisOutline,
  type OutlineGroup,
} from './logic/group';
import { subtotalPlan, subtotalRows } from './logic/subtotal';

/**
 * Data > Outline's commands on the active sheet, each one undoable step:
 * Group, Ungroup, Show and Hide Detail, Auto Outline, Clear Outline, the
 * Settings and Subtotal.
 */

/** The dialog names Outline opens; Group's target says `group` or `ungroup`. */
export const OUTLINE_GROUP = 'outlineGroup';
export const OUTLINE_SETTINGS = 'outlineSettings';
export const SUBTOTAL_DIALOG = 'subtotal';

/** Excel's message when Subtotal finds no list around the selection. */
export const NO_LIST =
  'The command could not be completed by using the range specified. Select a single cell within the range and try the command again.';

const AXES: readonly Axis[] = ['rows', 'cols'];

const hiddenOf = (sheet: Sheet, axis: Axis) =>
  axis === 'rows' ? sheet.hiddenRows : sheet.hiddenCols;

const sameSet = (a: ReadonlySet<number>, b: ReadonlySet<number>) =>
  a.size === b.size && [...a].every((each) => b.has(each));

function sameAxis(a: AxisOutline, b: AxisOutline): boolean {
  return (
    a.summaryAfter === b.summaryAfter &&
    sameSet(a.collapsed, b.collapsed) &&
    sameSet(a.hidden, b.hidden) &&
    a.levels.size === b.levels.size &&
    [...a.levels].every(([index, level]) => b.levels.get(index) === level)
  );
}

/** Stores new outlines for one or both axes, showing and hiding rows and columns as they say. */
function commitOutline(
  store: SheetsStore,
  label: string,
  changes: readonly (readonly [Axis, AxisOutline])[],
): void {
  const sheet = activeSheetOf(store.getState());
  const changed = changes.filter(([axis, next]) => !sameAxis(axisOf(sheet, axis), next));
  if (!changed.length) return;
  let draft: Sheet = sheet;
  for (const [axis, next] of changed) draft = { ...draft, ...sheetPatch(draft, axis, next) };
  store.getState().transact(label, (tx) => {
    tx.updateSheet(sheet.id, { outline: draft.outline });
    for (const axis of AXES) {
      const before = hiddenOf(sheet, axis);
      const after = hiddenOf(draft, axis);
      const show = [...before].filter((index) => !after.has(index));
      const hide = [...after].filter((index) => !before.has(index));
      if (show.length) tx.setHidden(sheet.id, axis, show, false);
      if (hide.length) tx.setHidden(sheet.id, axis, hide, true);
    }
  });
}

/** The selection's one range, or Excel's complaint about several. */
function singleRange(store: SheetsStore): RangeRef | undefined {
  const { ranges } = store.getState().selection;
  if (ranges.length > 1) {
    showAlert(store, MULTIPLE_RANGES);
    return undefined;
  }
  return ranges[0];
}

/**
 * Group (Shift+Alt+Right) and, with `ungroupIt`, Ungroup (Shift+Alt+Left):
 * whole rows or columns go straight; a range of cells asks which first.
 */
export function groupSelection(store: SheetsStore, ungroupIt = false): void {
  const range = singleRange(store);
  if (!range) return;
  if (isWholeRows(range) && !isWholeColumns(range)) groupLines(store, 'rows', ungroupIt);
  else if (isWholeColumns(range) && !isWholeRows(range)) groupLines(store, 'cols', ungroupIt);
  else store.getState().openDialog(OUTLINE_GROUP, ungroupIt ? 'ungroup' : 'group');
}

/** Groups (or ungroups) the rows or columns the selection spans. */
export function groupLines(store: SheetsStore, axis: Axis, ungroupIt = false): void {
  const range = singleRange(store);
  if (!range) return;
  const [from, to] = axis === 'rows' ? [range.top, range.bottom] : [range.left, range.right];
  const current = axisOf(activeSheetOf(store.getState()), axis);
  if (ungroupIt) {
    commitOutline(store, 'Ungroup', [[axis, ungroup(current, from, to)]]);
    return;
  }
  const next = group(current, from, to);
  if ('problem' in next) showAlert(store, next.problem);
  else commitOutline(store, 'Group', [[axis, next]]);
}

/** The axis Show and Hide Detail work on: columns when they are selected or only they are grouped. */
function detailAxis(store: SheetsStore): Axis {
  const state = store.getState();
  const range = state.selection.ranges[state.selection.activeRange];
  if (range && isWholeColumns(range) && !isWholeRows(range)) return 'cols';
  const { outline } = activeSheetOf(state);
  return !outline?.rows.size && outline?.cols.size ? 'cols' : 'rows';
}

/** Show Detail, or Hide Detail with `show` false, for the group at the active cell. */
export function setDetail(store: SheetsStore, show: boolean): void {
  const state = store.getState();
  const axis = detailAxis(store);
  const index = axis === 'rows' ? state.selection.active.row : state.selection.active.col;
  const current = axisOf(activeSheetOf(state), axis);
  const next = show ? showDetail(current, index) : hideDetail(current, index);
  commitOutline(store, show ? 'Show Detail' : 'Hide Detail', [[axis, next]]);
}

/** A level button on the outline bar: shows the rows (or columns) above `level`. */
export function showOutlineLevel(store: SheetsStore, axis: Axis, level: number): void {
  const current = axisOf(activeSheetOf(store.getState()), axis);
  commitOutline(store, level > 1 ? 'Show Detail' : 'Hide Detail', [
    [axis, showLevel(current, level)],
  ]);
}

/** A group's + or − button on the outline bar. */
export function toggleOutlineGroup(store: SheetsStore, axis: Axis, target: OutlineGroup): void {
  const current = axisOf(activeSheetOf(store.getState()), axis);
  commitOutline(store, target.collapsed ? 'Show Detail' : 'Hide Detail', [
    [axis, toggleGroup(current, target)],
  ]);
}

/** Clear Outline: no more groups on either axis; rows already hidden stay hidden. */
export function clearSheetOutline(store: SheetsStore): void {
  const sheet = activeSheetOf(store.getState());
  commitOutline(
    store,
    'Clear Outline',
    AXES.map((axis) => [axis, clearOutline(axisOf(sheet, axis))] as const),
  );
}

/** The range a list command works on: the selection when it is more than a cell, else the data around it. */
function listRange(store: SheetsStore): RangeRef | undefined {
  const state = store.getState();
  const range = singleRange(store);
  if (!range) return undefined;
  if (range.bottom > range.top || range.right > range.left) return range;
  const { row, col } = state.selection.active;
  return currentRegion(activeSheetOf(state), row, col);
}

/** Auto Outline: groups the rows and columns that summary formulas add up, or says why not. */
export function autoOutlineSelection(store: SheetsStore, direction?: OutlineDirection): void {
  const sheet = activeSheetOf(store.getState());
  const range = listRange(store);
  if (!range) return;
  const result = autoOutline(sheet, range);
  if ('problem' in result) {
    showAlert(store, result.problem);
    return;
  }
  const fresh = (axis: Axis, summaryAfter: boolean | undefined): AxisOutline => {
    const current = axisOf(sheet, axis);
    return {
      ...current,
      levels: result[axis],
      collapsed: new Set(),
      summaryAfter: summaryAfter ?? current.summaryAfter,
    };
  };
  commitOutline(store, 'Auto Outline', [
    ['rows', fresh('rows', direction?.summaryBelow)],
    ['cols', fresh('cols', direction?.summaryRight)],
  ]);
}

/** The outline Settings' OK: where summaries sit on each axis. */
export function setOutlineDirection(store: SheetsStore, direction: OutlineDirection): void {
  const sheet = activeSheetOf(store.getState());
  commitOutline(store, 'Settings', [
    ['rows', { ...axisOf(sheet, 'rows'), summaryAfter: direction.summaryBelow }],
    ['cols', { ...axisOf(sheet, 'cols'), summaryAfter: direction.summaryRight }],
  ]);
}

/** The settings dialog's starting direction, from the active sheet. */
export function outlineDirection(store: SheetsStore): OutlineDirection {
  const { outline } = activeSheetOf(store.getState());
  return {
    summaryBelow: outline?.summaryBelow ?? true,
    summaryRight: outline?.summaryRight ?? true,
  };
}

/** The list Subtotal works on, with its header row and at least one record; none says why not. */
export function subtotalList(store: SheetsStore): RangeRef | undefined {
  const list = listRange(store);
  return list && list.bottom > list.top ? list : undefined;
}

/** Data > Subtotal: the dialog on the list around the selection, or Excel's complaint. */
export function openSubtotal(store: SheetsStore): void {
  if (store.getState().selection.ranges.length > 1) {
    showAlert(store, MULTIPLE_RANGES);
    return;
  }
  if (subtotalList(store)) store.getState().openDialog(SUBTOTAL_DIALOG);
  else showAlert(store, NO_LIST);
}

/**
 * Deletes the rows of `list` holding SUBTOTAL formulas and the row
 * outline, showing the rows it hid; answers the list that is left.
 */
function removeSubtotalRows(tx: Tx, store: SheetsStore, sheetId: number, list: RangeRef): RangeRef {
  const rows = subtotalRows(sheetOf(tx.workbook, sheetId), list);
  for (const row of rows)
    shift(
      tx,
      { type: 'delete', sheetId, axis: 'rows', at: row, count: 1 },
      store.getState().shifters,
    );
  const left = { ...list, bottom: list.bottom - rows.length };
  const sheet = sheetOf(tx.workbook, sheetId);
  const collapsed = [...sheet.hiddenRows].filter(
    (row) => row > left.top && row <= left.bottom && !sheet.filteredRows?.has(row),
  );
  if (collapsed.length) tx.setHidden(sheetId, 'rows', collapsed, false);
  if (sheet.outline) {
    const rows = { ...axisOf(sheet, 'rows'), levels: new Map(), collapsed: new Set<number>() };
    tx.updateSheet(sheetId, { outline: sheetPatch(sheet, 'rows', rows).outline });
  }
  return left;
}

/** Subtotal's OK: total rows at each change in a column, the row outline, and page breaks if asked. */
export function applySubtotals(store: SheetsStore, list: RangeRef, choice: SubtotalChoice): void {
  const state = store.getState();
  const sheetId = state.activeSheet;
  let result = list;
  state.transact('Subtotal', (tx) => {
    const range = choice.replace ? removeSubtotalRows(tx, store, sheetId, list) : list;
    const plan = subtotalPlan(sheetOf(tx.workbook, sheetId), range, choice);
    // Every row goes in before any formula is written, as the plan counts rows after the inserts.
    plan.inserts.forEach(({ before }, k) => {
      shift(
        tx,
        { type: 'insert', sheetId, axis: 'rows', at: before + k, count: 1 },
        state.shifters,
      );
    });
    plan.inserts.forEach(({ before, cells }, k) => {
      const row = before + k;
      for (const cell of cells) {
        const input = cell.formula === undefined ? (cell.value ?? null) : { formula: cell.formula };
        tx.setCell(sheetId, row, cell.col, input);
        if (cell.bold) tx.patchStyle(sheetId, [cellRange(row, cell.col)], { bold: true });
      }
    });
    const sheet = sheetOf(tx.workbook, sheetId);
    tx.updateSheet(sheetId, {
      outline: {
        ...(sheet.outline ?? createOutline()),
        rows: plan.levels,
        collapsedRows: new Set(),
        summaryBelow: choice.summaryBelow,
      },
    });
    if (plan.pageBreaks.length) {
      const breaks = sheet.pageBreaks ?? { rows: [], cols: [] };
      const rows = [...new Set([...breaks.rows, ...plan.pageBreaks])].sort((a, b) => a - b);
      tx.updateSheet(sheetId, { pageBreaks: { ...breaks, rows } });
    }
    result = { ...range, bottom: range.bottom + plan.inserts.length };
  });
  store.getState().select(rangeSelection(result), { reveal: false });
}

/** Subtotal's Remove All: the list's total rows and its row outline go. */
export function removeAllSubtotals(store: SheetsStore, list: RangeRef): void {
  const state = store.getState();
  let result = list;
  state.transact('Remove Subtotals', (tx) => {
    result = removeSubtotalRows(tx, store, state.activeSheet, list);
  });
  store.getState().select(rangeSelection(result), { reveal: false });
}

/**
 * Shift+Alt+Right groups and Shift+Alt+Left ungroups, as in Excel for
 * Windows; Cmd+Shift+K and Cmd+Shift+J do the same on a Mac.
 */
export function outlineKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (store.getState().edit || !event.shiftKey) return false;
  let ungroupIt: boolean;
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'ArrowRight')
    ungroupIt = false;
  else if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'ArrowLeft')
    ungroupIt = true;
  else if (event.metaKey && !event.altKey && event.code === 'KeyK') ungroupIt = false;
  else if (event.metaKey && !event.altKey && event.code === 'KeyJ') ungroupIt = true;
  else return false;
  groupSelection(store, ungroupIt);
  return true;
}
