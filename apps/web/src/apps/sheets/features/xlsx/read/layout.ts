import { MAX_COLS, MAX_ROWS, rangeSize } from '../../../shared/model/address';
import { createOutline, MAX_OUTLINE_LEVEL } from '../../../shared/model/outline';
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

const outlineOf = (sheet: Sheet) => (sheet.outline ??= createOutline());

/** A `<row>`'s or `<col>`'s outline level and collapsed flag, kept when either is set. */
function readOutlineMark(
  node: Element,
  sheet: Sheet,
  axis: 'rows' | 'cols',
  from: number,
  to: number,
) {
  const level = Math.min(MAX_OUTLINE_LEVEL, Math.max(0, numAttr(node, 'outlineLevel') ?? 0));
  const collapsed = boolAttr(node, 'collapsed', false);
  if (!level && !collapsed) return;
  const outline = outlineOf(sheet);
  for (let index = from; index <= to; index++) {
    if (level) outline[axis].set(index, Math.trunc(level));
    if (collapsed) (axis === 'rows' ? outline.collapsedRows : outline.collapsedCols).add(index);
  }
}

/** `<sheetPr><outlinePr>`: where summary rows and columns sit; below and right unless it says. */
export function readOutlinePr(sheetPr: Element | undefined, sheet: Sheet) {
  const pr = kid(sheetPr, 'outlinePr');
  const below = boolAttr(pr, 'summaryBelow', true);
  const right = boolAttr(pr, 'summaryRight', true);
  if (below && right) return;
  Object.assign(outlineOf(sheet), { summaryBelow: below, summaryRight: right });
}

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
    readOutlineMark(col, sheet, 'cols', min, max);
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
    readOutlineMark(node, sheet, 'rows', row, row);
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
  if (boolAttr(view, 'showFormulas', false)) sheet.showFormulas = true;
  const zoom = numAttr(view, 'zoomScale');
  if (zoom !== undefined && zoom > 0) sheet.zoom = Math.max(10, Math.min(400, Math.round(zoom)));

  const pane = kid(view, 'pane');
  const state = attr(pane, 'state');
  if (state === 'frozen' || state === 'frozenSplit') {
    const rows = Math.max(0, Math.trunc(numAttr(pane, 'ySplit') ?? 0));
    const cols = Math.max(0, Math.trunc(numAttr(pane, 'xSplit') ?? 0));
    if (rows || cols) {
      sheet.freeze = { rows, cols };
      // Frozen while scrolled: the frozen panes show from the view's top-left cell.
      const corner = parseRangeRef(attr(view, 'topLeftCell'));
      if (corner && corner.top > 0 && corner.top < rows) sheet.freeze.top = corner.top;
      if (corner && corner.left > 0 && corner.left < cols) sheet.freeze.left = corner.left;
    }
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
