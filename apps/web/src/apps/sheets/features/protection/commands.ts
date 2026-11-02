import {
  openRange,
  type ProtectedRange,
  type SheetProtection,
  type WorkbookProtection,
} from '../../shared/model/protection';
import { showAlert } from '../../shared/store/alert';
import type { SheetsState, SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { checkPassword } from './logic/password';

/**
 * Review > Protect Sheet and Protect Workbook, as commands: each change is
 * one step Undo takes back, as the rest of a workbook's changes are.
 */

/** Dialog names. */
export const PROTECT_SHEET = 'protectSheet';
export const UNPROTECT_SHEET = 'unprotectSheet';
export const PROTECT_WORKBOOK = 'protectWorkbook';
export const UNPROTECT_WORKBOOK = 'unprotectWorkbook';
export const ALLOW_EDIT_RANGES = 'allowEditRanges';

/** Excel's words when a password typed to unprotect doesn't match. */
export const WRONG_PASSWORD =
  'The password you supplied is not correct. Verify that the CAPS LOCK key is off and be sure to use the correct capitalization.';

/** Excel's words when Confirm Password's second typing differs from the first. */
export const PASSWORDS_DIFFER = 'Confirmation password is not identical.';

/** The active sheet's protection, when it's on. */
export function activeProtection(state: SheetsState): SheetProtection | undefined {
  return sheetOf(state.engine.workbook, state.activeSheet).protection;
}

/** Turns a sheet's protection on, or off with undefined. */
export function setSheetProtection(
  store: SheetsStore,
  sheetId: number,
  protection: SheetProtection | undefined,
): void {
  const label = protection ? 'Protect Sheet' : 'Unprotect Sheet';
  store.getState().transact(label, (tx) => {
    const sheet = sheetOf(tx.workbook, sheetId);
    const before = sheet.protection;
    const apply = (value: SheetProtection | undefined) => {
      const target = sheetOf(store.getState().engine.workbook, sheetId);
      if (value) target.protection = value;
      else delete target.protection;
      tx.touch(sheetId);
    };
    apply(protection);
    tx.record({ undo: () => apply(before), redo: () => apply(protection) });
  });
}

/** Puts a sheet's Allow Edit Ranges in place of those it had. */
export function setProtectedRanges(
  store: SheetsStore,
  sheetId: number,
  ranges: ProtectedRange[],
): void {
  store.getState().transact('Allow Edit Ranges', (tx) => {
    const before = sheetOf(tx.workbook, sheetId).protectedRanges;
    const apply = (value: ProtectedRange[] | undefined) => {
      const target = sheetOf(store.getState().engine.workbook, sheetId);
      if (value?.length) target.protectedRanges = value;
      else delete target.protectedRanges;
      tx.touch(sheetId);
    };
    apply(ranges);
    tx.record({ undo: () => apply(before), redo: () => apply(ranges) });
  });
}

/** Turns Protect Workbook on, or off with undefined. */
export function setWorkbookProtection(
  store: SheetsStore,
  protection: WorkbookProtection | undefined,
): void {
  const label = protection ? 'Protect Workbook' : 'Unprotect Workbook';
  store.getState().transact(label, (tx) => {
    const before = tx.workbook.protection;
    const apply = (value: WorkbookProtection | undefined) => {
      const book = store.getState().engine.workbook;
      if (value) book.protection = value;
      else delete book.protection;
    };
    apply(protection);
    tx.record({ undo: () => apply(before), redo: () => apply(protection) });
  });
}

/**
 * Review > Protect Sheet on a protected sheet, Unprotect Sheet: straight
 * off when it has no password, else the Unprotect Sheet dialog asks.
 */
export function unprotectSheet(store: SheetsStore): void {
  const state = store.getState();
  const protection = activeProtection(state);
  if (!protection) return;
  if (protection.password) state.openDialog(UNPROTECT_SHEET);
  else {
    setSheetProtection(store, state.activeSheet, undefined);
    state.focus();
  }
}

/** Protect Workbook while it's on: off at once without a password, else asks for it. */
export function unprotectWorkbook(store: SheetsStore): void {
  const state = store.getState();
  const protection = state.engine.workbook.protection;
  if (!protection) return;
  if (protection.password) state.openDialog(UNPROTECT_WORKBOOK);
  else {
    setWorkbookProtection(store, undefined);
    state.focus();
  }
}

/**
 * Takes protection off once `password` is shown to be the right one;
 * otherwise says so, as Excel does, and leaves it on. Whether it came off.
 */
export async function unprotectWith(
  store: SheetsStore,
  what: 'sheet' | 'workbook',
  password: string,
): Promise<boolean> {
  const state = store.getState();
  const sheetId = state.activeSheet;
  const hash =
    what === 'sheet'
      ? activeProtection(state)?.password
      : state.engine.workbook.protection?.password;
  if (!(await checkPassword(password, hash))) {
    showAlert(store, WRONG_PASSWORD);
    return false;
  }
  if (what === 'sheet') setSheetProtection(store, sheetId, undefined);
  else setWorkbookProtection(store, undefined);
  return true;
}

/**
 * Unlock Range: once `password` is shown to be the Allow Edit Range's (on
 * the sheet showing, by its title), its cells can change until the
 * workbook closes; otherwise says so. Whether it opened.
 */
export async function unlockRangeWith(
  store: SheetsStore,
  title: string,
  password: string,
): Promise<boolean> {
  const range = sheetOf(
    store.getState().engine.workbook,
    store.getState().activeSheet,
  ).protectedRanges?.find((each) => each.name === title);
  if (!range) return true;
  if (!(await checkPassword(password, range.password))) {
    showAlert(store, WRONG_PASSWORD);
    return false;
  }
  openRange(range);
  return true;
}
