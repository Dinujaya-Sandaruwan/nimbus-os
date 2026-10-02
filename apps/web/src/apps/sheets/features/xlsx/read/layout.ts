import { MAX_COLS, MAX_ROWS, rangeSize } from '../../../shared/model/address';
import { MAX_COL_WIDTH, MAX_ROW_HEIGHT, pointsToPx, type Sheet } from '../../../shared/model/sheet';
import { attr, boolAttr, kid, kids, numAttr } from '../../../shared/ooxml/xml';

import { parseRangeRef, type CellContext } from './cells';

/**
 * A worksheet's sizes and merges: `<sheetFormatPr>`, `<cols>`, the
 * attributes of each `<row>` and `<mergeCells>`. Widths in a file are in
 * characters of the default font's widest digit, padding included, so 64
 * pixels is 9.140625; heights are in points.
 */

/** Pixels for a `<col width>` or `defaultColWidth`. */
export const widthToPx = (width: number) =>
  Math.max(0, Math.min(MAX_COL_WIDTH, Math.round(width * 7)));

const heightToPx = (points: number) => Math.max(0, Math.min(MAX_ROW_HEIGHT, pointsToPx(points)));

export function readSheetFormat(format: Element | undefined, sheet: Sheet) {
  const width = numAttr(format, 'defaultColWidth');
  const base = numAttr(format, 'baseColWidth');
  if (width !== undefined && width > 0) sheet.defaultColWidth = widthToPx(width);
  // Excel's own: the base width in digits plus padding, rounded up to a multiple of 8 pixels.
  else if (base !== undefined && base >= 0)
    sheet.defaultColWidth = Math.ceil((base * 7 + 5) / 8) * 8;
  const height = numAttr(format, 'defaultRowHeight');
  if (height !== undefined && height > 0) sheet.defaultRowHeight = heightToPx(height);
}

export function readCols(cols: Element | undefined, sheet: Sheet, ctx: CellContext) {
  for (const col of kids(cols, 'col')) {
    const min = Math.max(1, numAttr(col, 'min') ?? 1) - 1;
    const max = Math.min(MAX_COLS, numAttr(col, 'max') ?? min + 1) - 1;
    const width = numAttr(col, 'width');
    const px = width === undefined ? undefined : widthToPx(width);
    const hidden = boolAttr(col, 'hidden', false);
    const xf = numAttr(col, 'style');
    const style = xf === undefined ? 0 : ctx.style(xf);
    for (let c = min; c <= max; c++) {
      if (px !== undefined && px !== sheet.defaultColWidth) sheet.colWidths.set(c, px);
      if (hidden) sheet.hiddenCols.add(c);
      if (style) sheet.colStyles.set(c, style);
    }
  }
}

/** Each row's height, hidden state and style; rows without `r` follow the one before. */
export function readRows(sheetData: Element | undefined, sheet: Sheet, ctx: CellContext) {
  let row = -1;
  for (const node of kids(sheetData, 'row')) {
    const r = numAttr(node, 'r');
    row = r === undefined ? row + 1 : r - 1;
    if (row < 0 || row >= MAX_ROWS) continue;
    // Heights Excel fitted to the text are left for Sheets to fit again.
    const ht = numAttr(node, 'ht');
    if (ht !== undefined && boolAttr(node, 'customHeight', false)) {
      const px = heightToPx(ht);
      if (px !== sheet.defaultRowHeight) sheet.rowHeights.set(row, px);
    }
    if (boolAttr(node, 'hidden', false)) sheet.hiddenRows.add(row);
    const xf = numAttr(node, 's');
    if (xf !== undefined && boolAttr(node, 'customFormat', false)) {
      const style = ctx.style(xf);
      if (style) sheet.rowStyles.set(row, style);
    }
  }
}

export function readMerges(mergeCells: Element | undefined, sheet: Sheet) {
  for (const merge of kids(mergeCells, 'mergeCell')) {
    const range = parseRangeRef(attr(merge, 'ref'));
    if (range && rangeSize(range) > 1) sheet.merges.push(range);
  }
}

/** The first window's view of the sheet: frozen panes, zoom, gridlines and selection. */
export function readSheetView(sheetViews: Element | undefined, sheet: Sheet) {
  const view = kid(sheetViews, 'sheetView');
  if (!view) return;
  sheet.showGridlines = boolAttr(view, 'showGridLines', true);
  const zoom = numAttr(view, 'zoomScale');
  if (zoom !== undefined && zoom > 0) sheet.zoom = Math.max(10, Math.min(400, Math.round(zoom)));

  const pane = kid(view, 'pane');
  const state = attr(pane, 'state');
  if (state === 'frozen' || state === 'frozenSplit') {
    const rows = Math.max(0, Math.trunc(numAttr(pane, 'ySplit') ?? 0));
    const cols = Math.max(0, Math.trunc(numAttr(pane, 'xSplit') ?? 0));
    if (rows || cols) sheet.freeze = { rows, cols };
  }

  // A sheet with panes keeps a selection per pane; the active pane's is the one shown.
  const selections = kids(view, 'selection');
  const activePane = attr(pane, 'activePane') ?? 'topLeft';
  const selection =
    selections.find((node) => (attr(node, 'pane') ?? 'topLeft') === activePane) ?? selections[0];
  if (!selection) return;
  const ranges = (attr(selection, 'sqref') ?? '')
    .split(/\s+/)
    .map((ref) => parseRangeRef(ref))
    .filter((range) => range !== undefined);
  const active = parseRangeRef(attr(selection, 'activeCell'));
  const first = ranges[0];
  if (active) sheet.selection = { active: { row: active.top, col: active.left }, ranges };
  else if (first) sheet.selection = { active: { row: first.top, col: first.left }, ranges };
  if (!sheet.selection.ranges.length) {
    const { row, col } = sheet.selection.active;
    sheet.selection.ranges = [{ top: row, left: col, bottom: row, right: col }];
  }
}
