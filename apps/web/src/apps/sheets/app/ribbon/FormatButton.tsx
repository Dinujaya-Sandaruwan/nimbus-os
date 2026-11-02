import { Rows3 } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { activeStyle, formatCells } from '../../features/format/cellFormat';
import { openFormatCells } from '../../features/format/cells/formatCells';
import {
  activeProtection,
  PROTECT_SHEET,
  unprotectSheet,
} from '../../features/protection/commands';
import {
  colorEntries,
  MOVE_OR_COPY,
  requestRename,
  UNHIDE_SHEET,
} from '../../features/sheetTabs/tabMenu';
import { COLUMN_WIDTH, ROW_HEIGHT, STANDARD_WIDTH } from '../../features/sizing/SizeDialogs';
import { hiddenSheets, hideSheet, sheetsFixed, visibleSheets } from '../../shared/store/sheetOps';
import {
  anyHidden,
  autoFit,
  hideLines,
  selectedSpans,
  unhideLines,
  type LineAxis,
} from '../../shared/store/sizing';
import { activeSheetOf, useSheetsStore, type SheetsStore } from '../../shared/store/store';

function formatMenu(store: SheetsStore): MenuEntry[] {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { workbook } = state.engine;
  const fixed = sheetsFixed(store);
  const open = (name: string) => () => store.getState().openDialog(name);
  const spans = (axis: LineAxis) => selectedSpans(store.getState().selection, axis);
  const fit = (axis: LineAxis) => () => autoFit(store, axis, spans(axis));
  const hide = (axis: LineAxis) => () => hideLines(store, axis, spans(axis));
  const unhide = (axis: LineAxis) => () => unhideLines(store, axis, spans(axis));
  const locked = activeStyle(state).locked;
  const isProtected = activeProtection(state) !== undefined;
  return [
    { type: 'header', label: 'Cell Size' },
    { label: 'Row Height...', onSelect: open(ROW_HEIGHT) },
    { label: 'AutoFit Row Height', onSelect: fit('rows') },
    { label: 'Column Width...', onSelect: open(COLUMN_WIDTH) },
    { label: 'AutoFit Column Width', onSelect: fit('cols') },
    { label: 'Default Width...', onSelect: open(STANDARD_WIDTH) },
    { type: 'header', label: 'Visibility' },
    {
      label: 'Hide & Unhide',
      submenu: [
        { label: 'Hide Rows', shortcut: 'Ctrl+9', onSelect: hide('rows') },
        { label: 'Hide Columns', shortcut: 'Ctrl+0', onSelect: hide('cols') },
        {
          label: 'Hide Sheet',
          disabled: fixed || visibleSheets(workbook).length <= 1,
          onSelect: () => hideSheet(store, sheet.id),
        },
        { type: 'separator' },
        {
          label: 'Unhide Rows',
          shortcut: 'Ctrl+Shift+9',
          disabled: !anyHidden(sheet, 'rows', spans('rows')),
          onSelect: unhide('rows'),
        },
        {
          label: 'Unhide Columns',
          shortcut: 'Ctrl+Shift+0',
          disabled: !anyHidden(sheet, 'cols', spans('cols')),
          onSelect: unhide('cols'),
        },
        {
          label: 'Unhide Sheet...',
          disabled: fixed || hiddenSheets(workbook).length === 0,
          onSelect: open(UNHIDE_SHEET),
        },
      ],
    },
    { type: 'header', label: 'Organize Sheets' },
    { label: 'Rename Sheet', disabled: fixed, onSelect: () => requestRename(store, sheet.id) },
    {
      label: 'Move or Copy Sheet...',
      disabled: fixed,
      onSelect: () => store.getState().openDialog(MOVE_OR_COPY, String(sheet.id)),
    },
    { label: 'Tab Color', disabled: fixed, submenu: colorEntries(store, sheet.id) },
    { type: 'header', label: 'Protection' },
    isProtected
      ? { label: 'Unprotect Sheet...', onSelect: () => unprotectSheet(store) }
      : { label: 'Protect Sheet...', onSelect: open(PROTECT_SHEET) },
    {
      label: 'Lock Cell',
      checked: locked,
      disabled: isProtected,
      onSelect: () => formatCells(store, 'Lock Cell', { locked: !locked }),
    },
    { label: 'Format Cells...', shortcut: 'Ctrl+1', onSelect: () => openFormatCells(store) },
  ];
}

/**
 * Home's Format menu: everything for the size, visibility and protection
 * of rows, columns and sheets. It gathers commands from several features,
 * so it is composed here.
 */
export function FormatButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Format"
      size="large"
      icon={<Rows3 size={22} />}
      tip="Change row height or column width, organize sheets, or protect or hide cells."
      menu={() => formatMenu(store)}
    />
  );
}
