import type { MenuEntry } from '@/shell/menu/types';

import type { CellRef } from '../../shared/model/address';
import { hyperlinkAt } from '../../shared/model/hyperlink';
import { sheetForbids } from '../../shared/model/protection';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { activeLink, followHyperlink, linkTip, openLinkDialog, removeHyperlinks } from './links';

/** Holding the button this long on a link selects its cell instead of following it. */
const HOLD_MS = 1000;

/** Whether the showing sheet's protection keeps links from being added or changed. */
export function linksLocked(store: SheetsStore): boolean {
  return sheetForbids(activeSheetOf(store.getState()), 'insertHyperlinks');
}

/** Ctrl+K (Cmd+K on a Mac) opens Insert Hyperlink, as in Excel. */
export function linkKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return false;
  if (event.code !== 'KeyK' || store.getState().edit || linksLocked(store)) return false;
  openLinkDialog(store);
  return true;
}

/**
 * A plain click on a cell with a link selects it and follows the link
 * when let go, unless held a second or dragged off, as Excel does.
 */
export function linkPointerDown(
  store: SheetsStore,
  cell: CellRef,
  event: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
): { move: (to: CellRef) => void; end: () => void } | null {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    return null;
  const state = store.getState();
  if (state.edit) return null;
  const link = hyperlinkAt(activeSheetOf(state).hyperlinks, cell.row, cell.col);
  if (!link) return null;
  state.select(cellSelection(cell.row, cell.col));
  const start = performance.now();
  let moved = false;
  return {
    move: (to) => {
      moved ||= to.row !== cell.row || to.col !== cell.col;
    },
    end: () => {
      if (!moved && performance.now() - start < HOLD_MS) followHyperlink(store, link);
    },
  };
}

/** Shows the pointing hand and the link's ScreenTip over a cell with a link. */
export function linkHover(store: SheetsStore, cell: CellRef | null, element: HTMLElement): void {
  const state = store.getState();
  const link =
    cell && !state.edit && hyperlinkAt(activeSheetOf(state).hyperlinks, cell.row, cell.col);
  const cursor = link ? 'pointer' : '';
  const title = link ? linkTip(link) : '';
  if (element.style.cursor !== cursor) element.style.cursor = cursor;
  if (element.title !== title) element.title = title;
}

/** The cell right-click menu's link items: Link, or Edit, Open and Remove Hyperlink. */
export function linkMenu(store: SheetsStore): MenuEntry[] {
  const locked = linksLocked(store);
  const link = activeLink(store.getState());
  if (!link)
    return [
      {
        label: 'Link',
        shortcut: 'Ctrl+K',
        disabled: locked,
        onSelect: () => openLinkDialog(store),
      },
    ];
  return [
    { label: 'Edit Hyperlink...', disabled: locked, onSelect: () => openLinkDialog(store) },
    { label: 'Open Hyperlink', onSelect: () => followHyperlink(store, link) },
    { label: 'Remove Hyperlink', disabled: locked, onSelect: () => removeHyperlinks(store, true) },
  ];
}
