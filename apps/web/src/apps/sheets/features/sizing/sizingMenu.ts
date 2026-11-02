import type { MenuEntry } from '@/shell/menu/types';

import {
  anyHidden,
  hideLines,
  selectedSpans,
  unhideLines,
  type LineAxis,
} from '../../shared/store/sizing';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { COLUMN_WIDTH, ROW_HEIGHT } from './SizeDialogs';

/** What sizing adds to the column and row header menus: the size, Hide and Unhide. */
export function sizingMenu(store: SheetsStore, axis: LineAxis): MenuEntry[] {
  const state = store.getState();
  const spans = selectedSpans(state.selection, axis);
  const cols = axis === 'cols';
  return [
    {
      label: cols ? 'Column Width...' : 'Row Height...',
      onSelect: () => store.getState().openDialog(cols ? COLUMN_WIDTH : ROW_HEIGHT),
    },
    { label: 'Hide', onSelect: () => hideLines(store, axis, spans) },
    {
      label: 'Unhide',
      disabled: !anyHidden(activeSheetOf(state), axis, spans),
      onSelect: () => unhideLines(store, axis, spans),
    },
  ];
}

/**
 * Excel's keys for hiding: Ctrl+9 hides the selected rows and Ctrl+0 the
 * columns; with Shift they unhide them. True when the key was one of them.
 */
export function sizingKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return false;
  const axis: LineAxis | null =
    event.code === 'Digit9' ? 'rows' : event.code === 'Digit0' ? 'cols' : null;
  if (!axis || store.getState().edit) return false;
  const spans = selectedSpans(store.getState().selection, axis);
  if (event.shiftKey) unhideLines(store, axis, spans);
  else hideLines(store, axis, spans);
  return true;
}
