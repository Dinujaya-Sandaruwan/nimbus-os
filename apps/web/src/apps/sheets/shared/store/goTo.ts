import {
  cellName,
  parseSheetA1,
  rangeToA1,
  sameRange,
  sheetPrefix,
  type RangeRef,
} from '../model/address';
import { findName, isValidName, sheetByName, type Workbook } from '../model/workbook';

import type { Selection } from './selection';
import { activeSheetOf, type SheetsState, type SheetsStore } from './store';

/**
 * Going to a reference or name, as the Name Box and Go To do, and naming
 * the selection by typing a new name there.
 */

/** Where a reference or name points: a sheet and its ranges. */
export interface Target {
  sheetId: number;
  ranges: RangeRef[];
}

/**
 * Reads `text` as references (`B2`, `Sheet2!A1:C3`, `A1,C3`, `A:A`) on
 * the sheet `sheetId` unless they name another, or as a defined name
 * referring to them. Undefined when it's neither.
 */
export function resolveTarget(
  workbook: Workbook,
  sheetId: number,
  text: string,
  depth = 0,
): Target | undefined {
  // A name referring to itself, or names going round, lead nowhere.
  if (depth > 8) return undefined;
  const parts = text.split(',').map((part) => part.trim());
  let target: Target | undefined;
  for (const part of parts) {
    const parsed = parseSheetA1(part.replace(/^=/, ''));
    if (!parsed || parsed.sheetEnd !== undefined) {
      if (parts.length > 1) return undefined;
      const name = findName(workbook, part, sheetId);
      return name && resolveTarget(workbook, sheetId, name.formula, depth + 1);
    }
    const id = parsed.sheet === undefined ? sheetId : sheetByName(workbook, parsed.sheet)?.id;
    if (id === undefined || (target && target.sheetId !== id)) return undefined;
    const { top, left, bottom, right } = parsed.ref;
    target ??= { sheetId: id, ranges: [] };
    target.ranges.push({ top, left, bottom, right });
  }
  return target;
}

/**
 * What the Name Box shows: the name of the selection when a defined name
 * refers to exactly it, else the active cell's address.
 */
export function nameBoxText(
  state: Pick<SheetsState, 'engine' | 'activeSheet' | 'selection'>,
): string {
  const { workbook } = state.engine;
  const { ranges, active } = state.selection;
  const only = ranges.length === 1 ? ranges[0] : undefined;
  if (only) {
    for (const entry of workbook.names) {
      if (entry.hidden || (entry.scope !== undefined && entry.scope !== state.activeSheet))
        continue;
      const target = resolveTarget(workbook, state.activeSheet, entry.formula);
      const range = target?.ranges.length === 1 ? target.ranges[0] : undefined;
      if (target?.sheetId === state.activeSheet && range && sameRange(range, only))
        return entry.name;
    }
  }
  return cellName(active.row, active.col);
}

/** The names the Name Box lists: the workbook's and the showing sheet's, by name. */
export function namesListed(workbook: Workbook, sheetId: number): string[] {
  return workbook.names
    .filter((entry) => !entry.hidden && (entry.scope === undefined || entry.scope === sheetId))
    .filter((entry) => resolveTarget(workbook, sheetId, entry.formula))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/** Selects a target, switching sheets first when it's on another, and scrolls to it. */
export function goToTarget(store: SheetsStore, target: Target): void {
  const state = store.getState();
  if (target.sheetId !== state.activeSheet) state.setActiveSheet(target.sheetId);
  const first = target.ranges[0];
  if (!first) return;
  const last = target.ranges.length - 1;
  const lastRange = target.ranges[last] ?? first;
  const active = { row: lastRange.top, col: lastRange.left };
  const selection: Selection = {
    ranges: target.ranges.map((range) => ({ ...range })),
    active,
    activeRange: last,
    anchor: active,
  };
  store.getState().select(selection);
}

export type GoToResult = 'went' | 'named' | 'invalid';

/**
 * What typing in the Name Box does: goes to a reference or a defined name;
 * a new valid name instead names the selection, as Excel does.
 */
export function goToReference(store: SheetsStore, text: string): GoToResult {
  const state = store.getState();
  const { workbook } = state.engine;
  const target = resolveTarget(workbook, state.activeSheet, text);
  if (target) {
    goToTarget(store, target);
    return 'went';
  }
  if (!isValidName(text) || findName(workbook, text, state.activeSheet)) return 'invalid';
  const sheet = activeSheetOf(state);
  const formula = state.selection.ranges
    .map((range) => sheetPrefix(sheet.name) + rangeToA1(range, true))
    .join(',');
  state.transact(`Define Name ${text}`, (tx) =>
    tx.structure((engine) => engine.defineName({ name: text, formula })),
  );
  return 'named';
}
