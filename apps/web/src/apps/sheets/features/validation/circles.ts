import { createStore, useStore, type StoreApi } from 'zustand';

import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { validationContext } from './entryCheck';
import { MAX_CIRCLES, invalidCells } from './logic/check';

/** Excel's message when a sheet has more invalid cells than it circles. */
export const TOO_MANY_CIRCLES_MESSAGE = `This worksheet contains more than ${String(MAX_CIRCLES)} invalid cells. Only the first ${String(MAX_CIRCLES)} will be circled.`;

/** The sheets Circle Invalid Data is on for, one set per window, kept beside its store. */
interface Circles {
  sheets: ReadonlySet<number>;
}

const circles = new WeakMap<SheetsStore, StoreApi<Circles>>();

function circlesOf(store: SheetsStore): StoreApi<Circles> {
  let found = circles.get(store);
  if (!found) {
    found = createStore<Circles>()(() => ({ sheets: new Set() }));
    circles.set(store, found);
  }
  return found;
}

/** Whether a sheet's invalid cells are circled. */
export const circled = (store: SheetsStore, sheetId: number) =>
  circlesOf(store).getState().sheets.has(sheetId);

export function useCircled(store: SheetsStore, sheetId: number): boolean {
  return useStore(circlesOf(store), (state) => state.sheets.has(sheetId));
}

function setCircled(store: SheetsStore, sheetId: number, on: boolean): void {
  const state = circlesOf(store);
  const sheets = new Set(state.getState().sheets);
  if (on) sheets.add(sheetId);
  else sheets.delete(sheetId);
  state.setState({ sheets });
}

/**
 * Data > Data Validation > Circle Invalid Data: circles the active sheet's
 * cells whose values break their rule. Circles go as the cells are put
 * right, and all of them with Clear Validation Circles.
 */
export function circleInvalidData(store: SheetsStore): void {
  const sheet = activeSheetOf(store.getState());
  setCircled(store, sheet.id, true);
  const found = invalidCells(sheet, validationContext(store, sheet.id), MAX_CIRCLES + 1);
  if (found.length > MAX_CIRCLES) showAlert(store, TOO_MANY_CIRCLES_MESSAGE);
}

export function clearValidationCircles(store: SheetsStore): void {
  setCircled(store, activeSheetOf(store.getState()).id, false);
}
