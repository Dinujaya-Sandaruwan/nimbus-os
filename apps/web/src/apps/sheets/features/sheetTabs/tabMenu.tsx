import { createStore } from 'zustand';

import { colorLabel, resolveColor, STANDARD_COLORS, THEME_SLOTS } from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';
import type { MenuEntry } from '@/shell/menu/types';

import { sheetById } from '../../shared/model/workbook';
import { fromOfficeColor, toOfficeColor } from '../../shared/render/officeColor';
import {
  deleteSheet,
  hiddenSheets,
  hideSheet,
  insertSheet,
  setTabColor,
  sheetsFixed,
  visibleSheets,
} from '../../shared/store/sheetOps';
import type { SheetsStore } from '../../shared/store/store';

import styles from './SheetTabs.module.css';

/** The dialogs the tab menu opens, by the names DialogHost knows them by. */
export const MOVE_OR_COPY = 'moveOrCopySheet';
export const UNHIDE_SHEET = 'unhideSheet';
export const SHEET_NAME_PROBLEM = 'sheetNameProblem';

/** A rename asked for away from the tabs, which the tab strip takes up. */
export const renameRequest = createStore<{ store: SheetsStore; sheetId: number } | null>(
  () => null,
);

/** Has the tab strip start renaming a sheet, as Home > Format > Rename Sheet does. */
export function requestRename(store: SheetsStore, sheetId: number): void {
  renameRequest.setState({ store, sheetId }, true);
}

function swatch(hex: string) {
  return <span className={styles.swatch} style={{ background: hex }} aria-hidden />;
}

/** Tab Color's submenu: No Color, the theme's colours, then the standard ones. */
export function colorEntries(store: SheetsStore, sheetId: number): MenuEntry[] {
  const sheet = sheetById(store.getState().engine.workbook, sheetId);
  const current = toOfficeColor(sheet?.tabColor);
  const pick = (color: string) => () => setTabColor(store, sheetId, fromOfficeColor(color));
  return [
    { label: 'No Color', checked: !current, onSelect: () => setTabColor(store, sheetId, null) },
    { type: 'header', label: 'Theme Colors' },
    ...THEME_SLOTS.map((slot) => ({
      label: colorLabel(slot),
      icon: swatch(resolveColor(slot, OFFICE_THEME) ?? '#000000'),
      checked: current === slot,
      onSelect: pick(slot),
    })),
    { type: 'header', label: 'Standard Colors' },
    ...STANDARD_COLORS.map(([hex, name]) => ({
      label: name,
      icon: swatch(hex),
      checked: current === hex,
      onSelect: pick(hex),
    })),
  ];
}

/**
 * What right-clicking a sheet tab offers, as Excel's tab menu: Insert,
 * Delete, Rename, Move or Copy, Tab Color, Hide and Unhide, all greyed
 * while Protect Workbook keeps the sheets as they are.
 */
export function tabMenu(
  store: SheetsStore,
  sheetId: number,
  rename: (sheetId: number) => void,
): MenuEntry[] {
  const { workbook } = store.getState().engine;
  const fixed = sheetsFixed(store);
  const lastShowing = fixed || visibleSheets(workbook).length <= 1;
  const index = workbook.sheets.findIndex((sheet) => sheet.id === sheetId);
  return [
    { label: 'Insert Sheet', disabled: fixed, onSelect: () => insertSheet(store, index) },
    { label: 'Delete', disabled: lastShowing, onSelect: () => deleteSheet(store, sheetId) },
    { label: 'Rename', disabled: fixed, onSelect: () => rename(sheetId) },
    {
      label: 'Move or Copy...',
      disabled: fixed,
      onSelect: () => store.getState().openDialog(MOVE_OR_COPY, String(sheetId)),
    },
    { type: 'separator' },
    { label: 'Tab Color', disabled: fixed, submenu: colorEntries(store, sheetId) },
    { type: 'separator' },
    { label: 'Hide', disabled: lastShowing, onSelect: () => hideSheet(store, sheetId) },
    {
      label: 'Unhide...',
      disabled: fixed || hiddenSheets(workbook).length === 0,
      onSelect: () => store.getState().openDialog(UNHIDE_SHEET),
    },
  ];
}
