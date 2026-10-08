import { normalizeAddress } from '@/components/office/linkAddress';
import { notify } from '@/stores/notifications';
import { openPath, openUrl } from '@/system/open';

import { formatValue } from '../../shared/format/numberFormat';
import { getCell } from '../../shared/model/cells';
import { hyperlinkAt, withoutLinks, type Hyperlink } from '../../shared/model/hyperlink';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle, type CellStyle } from '../../shared/model/styles';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';
import { showAlert } from '../../shared/store/alert';
import { clearFormats, clearLinks } from '../../shared/store/clearing';
import { goToTarget, resolveTarget } from '../../shared/store/goTo';
import { activeSheetOf, type SheetsState, type SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

/** The Insert Hyperlink dialog's name in the store. */
export const LINK_DIALOG = 'hyperlink';

/** Excel's Hyperlink cell style: the theme's link colour, underlined. */
export const HYPERLINK_STYLE: Partial<CellStyle> = {
  fontColor: { theme: 10 },
  underline: 'single',
};

/** Excel's refusals when a link leads nowhere. */
export const BAD_REFERENCE = 'Reference isn’t valid.';
export const CANNOT_OPEN = 'Cannot open the specified file.';

/** What Insert Hyperlink's OK puts on the selected cells. */
export interface LinkInput {
  /** What the active cell shows; its address when empty. */
  text: string;
  address?: string;
  location?: string;
  tooltip?: string;
}

/** The link on the active cell, which Edit Hyperlink opens on. */
export function activeLink(state: Pick<SheetsState, 'engine' | 'activeSheet' | 'selection'>) {
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  return hyperlinkAt(sheet.hyperlinks, row, col);
}

/** Whether any selected cell has a link, for the menus' link items. */
export function selectionHasLinks(state: SheetsState): boolean {
  const links = activeSheetOf(state).hyperlinks;
  return !!links && withoutLinks(links, state.selection.ranges) !== links;
}

/** What a cell shows, as Text to display starts with. */
export function shownText(workbook: Workbook, sheet: Sheet, row: number, col: number): string {
  const value = getCell(sheet, row, col)?.value ?? null;
  const style = getStyle(workbook.styles, styleIdAt(sheet, row, col));
  return formatValue(value, style.numFmt, { dateSystem: workbook.date1904 ? 1904 : 1900 }).text;
}

/** Opens Insert Hyperlink (Ctrl+K), or Edit Hyperlink on a cell with a link. */
export function openLinkDialog(store: SheetsStore): void {
  const state = store.getState();
  if (state.edit) return;
  state.openDialog(LINK_DIALOG);
}

/**
 * Links the selected cells as Insert Hyperlink's OK does: the link on
 * each, in the Hyperlink style, and Text to display in the active cell
 * when it differs from what it shows (a formula's cell keeps its formula).
 */
export function setHyperlink(store: SheetsStore, input: LinkInput): void {
  const state = store.getState();
  const { activeSheet: sheetId, selection } = state;
  const editing = activeLink(state) !== undefined;
  const target: Omit<Hyperlink, 'range'> = {
    ...(input.address && { address: input.address }),
    ...(input.location && { location: input.location }),
    ...(input.tooltip && { tooltip: input.tooltip }),
  };
  state.transact(editing ? 'Edit Hyperlink' : 'Insert Hyperlink', (tx) => {
    const sheet = sheetOf(tx.workbook, sheetId);
    const { row, col } = selection.active;
    const text = [input.text, input.address, input.location].find(Boolean) ?? '';
    const formula = getCell(sheet, row, col)?.formula !== undefined;
    if (!formula && text !== shownText(tx.workbook, sheet, row, col))
      tx.setCell(sheetId, row, col, text);
    if (!editing) tx.patchStyle(sheetId, selection.ranges, HYPERLINK_STYLE);
    tx.updateSheet(sheetId, {
      hyperlinks: [
        ...withoutLinks(sheet.hyperlinks ?? [], selection.ranges),
        ...selection.ranges.map((range) => ({ range: { ...range }, ...target })),
      ],
    });
  });
}

/**
 * Takes the links off the selected cells: Clear Hyperlinks leaves their
 * look, Remove Hyperlinks clears their formatting too.
 */
export function removeHyperlinks(store: SheetsStore, formats: boolean): void {
  const state = store.getState();
  if (state.edit) return;
  const { activeSheet: sheetId, selection } = state;
  state.transact(formats ? 'Remove Hyperlinks' : 'Clear Hyperlinks', (tx) => {
    clearLinks(tx, sheetId, selection.ranges);
    if (formats) clearFormats(tx, sheetId, selection.ranges);
  });
}

/**
 * Where a link goes when clicked: a place in the workbook is selected,
 * a web page opens in Web and a file in its app; Excel's message when it
 * leads nowhere.
 */
export function followHyperlink(store: SheetsStore, link: Hyperlink): void {
  const state = store.getState();
  if (link.location && !link.address) {
    const target = resolveTarget(state.engine.workbook, state.activeSheet, link.location);
    if (target) goToTarget(store, target);
    else showAlert(store, BAD_REFERENCE);
    return;
  }
  const address = normalizeAddress(link.address ?? '');
  if (/^https?:/i.test(address)) openUrl(address);
  else if (/^mailto:/i.test(address))
    notify({
      appId: 'sheets',
      title: 'There’s no e-mail app',
      body: `Nimbus can’t send mail to ${address.replace(/^mailto:/i, '').split('?')[0] ?? ''}.`,
    });
  else if (address.startsWith('/')) void openPath(address);
  else showAlert(store, CANNOT_OPEN);
}

/** What resting the pointer on a link shows, as Excel words it. */
export function linkTip(link: Hyperlink): string {
  if (link.tooltip) return link.tooltip;
  const where = link.address ?? '';
  const place = link.location ? `${where ? `${where} - ` : ''}${link.location}` : where;
  return `${place} - Click once to follow. Click and hold to select this cell.`;
}
