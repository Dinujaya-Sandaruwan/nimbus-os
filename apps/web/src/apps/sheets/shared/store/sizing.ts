import { MAX_COLS, MAX_ROWS } from '../model/address';
import { hasContent } from '../model/cells';
import { MAX_COL_WIDTH, MAX_ROW_HEIGHT, mergeAt, type Sheet } from '../model/sheet';
import { getStyle, type StyleTable } from '../model/styles';
import { sheetById } from '../model/workbook';
import { fontPx } from '../render/cellCss';
import { cellText, textPad } from '../render/cellText';
import { measureText } from '../render/measure';

import type { Selection } from './selection';
import { activeSheetOf, type SheetsStore } from './store';

/**
 * Column widths and row heights: setting them, AutoFit, hiding and
 * unhiding, for the header drags, the header menus and Home's Format.
 * Sizes are pixels at 100%, as the sheet keeps them.
 */

export type LineAxis = 'rows' | 'cols';

/** A run of rows or columns, first to last. */
export type Span = readonly [number, number];

const countOf = (axis: LineAxis) => (axis === 'cols' ? MAX_COLS : MAX_ROWS);

/** The rows or columns the selection crosses, as sorted runs that don't overlap. */
export function selectedSpans(selection: Selection, axis: LineAxis): Span[] {
  const spans = selection.ranges
    .map((range): [number, number] =>
      axis === 'cols' ? [range.left, range.right] : [range.top, range.bottom],
    )
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span[0] <= last[1] + 1) last[1] = Math.max(last[1], span[1]);
    else merged.push([...span]);
  }
  return merged;
}

/** Whether the runs take in every row or column of the sheet. */
const wholeAxis = (spans: readonly Span[], axis: LineAxis) =>
  spans.length === 1 && spans[0]?.[0] === 0 && spans[0][1] === countOf(axis) - 1;

function* each(spans: readonly Span[]): Generator<number> {
  for (const [first, last] of spans) for (let index = first; index <= last; index++) yield index;
}

const label = (axis: LineAxis) => (axis === 'cols' ? 'Column Width' : 'Row Height');

/**
 * Sizes rows or columns, in one undoable step. Zero hides them, as
 * dragging a boundary shut does; null puts back the default. Every row or
 * column at once changes the sheet's default instead.
 */
export function resizeLines(
  store: SheetsStore,
  axis: LineAxis,
  spans: readonly Span[],
  size: number | null,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const max = axis === 'cols' ? MAX_COL_WIDTH : MAX_ROW_HEIGHT;
  const clamped = size === null ? null : Math.round(Math.max(0, Math.min(max, size)));
  state.transact(label(axis), (tx) => {
    if (clamped === 0) {
      tx.setHidden(sheet.id, axis, each(spans), true);
      return;
    }
    const sizes = axis === 'cols' ? sheet.colWidths : sheet.rowHeights;
    const hidden = axis === 'cols' ? sheet.hiddenCols : sheet.hiddenRows;
    const setOne = (index: number, value: number | null) =>
      axis === 'cols'
        ? tx.setColWidth(sheet.id, index, value)
        : tx.setRowHeight(sheet.id, index, value);
    if (wholeAxis(spans, axis)) {
      if (clamped !== null)
        tx.updateSheet(
          sheet.id,
          axis === 'cols' ? { defaultColWidth: clamped } : { defaultRowHeight: clamped },
        );
      for (const index of [...sizes.keys()]) setOne(index, null);
      tx.setHidden(sheet.id, axis, [...hidden], false);
      return;
    }
    const unhide: number[] = [];
    for (const index of each(spans)) {
      setOne(index, clamped);
      if (hidden.has(index)) unhide.push(index);
    }
    if (unhide.length) tx.setHidden(sheet.id, axis, unhide, false);
  });
}

/** Hides rows or columns, as Ctrl+9 and Ctrl+0 do. */
export function hideLines(store: SheetsStore, axis: LineAxis, spans: readonly Span[]): void {
  const state = store.getState();
  const sheetId = state.activeSheet;
  state.transact(axis === 'cols' ? 'Hide Columns' : 'Hide Rows', (tx) =>
    tx.setHidden(sheetId, axis, each(spans), true),
  );
}

/**
 * Shows the hidden rows or columns within the runs, as Unhide does for
 * those between the selected ones. A hidden first row or column is in a
 * run that reaches back to it, as selecting from the next one does.
 */
export function unhideLines(store: SheetsStore, axis: LineAxis, spans: readonly Span[]): boolean {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const hidden = axis === 'cols' ? sheet.hiddenCols : sheet.hiddenRows;
  const inside = [...hidden].filter((index) =>
    spans.some(([first, last]) => index >= first && index <= last),
  );
  if (!inside.length) return false;
  state.transact(axis === 'cols' ? 'Unhide Columns' : 'Unhide Rows', (tx) =>
    tx.setHidden(sheet.id, axis, inside, false),
  );
  return true;
}

/** Whether any row or column in the runs is hidden. */
export function anyHidden(sheet: Sheet, axis: LineAxis, spans: readonly Span[]): boolean {
  const hidden = axis === 'cols' ? sheet.hiddenCols : sheet.hiddenRows;
  for (const index of hidden)
    if (spans.some(([first, last]) => index >= first && index <= last)) return true;
  return false;
}

/** A row's height for one line of text in `points`, as Excel's 15 points for Calibri 11. */
export const lineHeightFor = (points: number): number => Math.ceil(fontPx(points, 1) * 1.36);

/** How many lines `text` takes wrapped in `room` pixels, breaking between words. */
export function wrappedLines(text: string, font: string, room: number): number {
  let lines = 0;
  for (const paragraph of text.split('\n')) {
    let line = '';
    lines++;
    for (const word of paragraph.split(/(?<=\s)/)) {
      const next = line + word;
      if (line && measureText(next.trimEnd(), font) > room) {
        lines++;
        line = word;
      } else line = next;
    }
  }
  return lines;
}

/**
 * The width one cell needs to show its contents on one line, or 0 when it
 * shows nothing. Merged cells don't count, as in Excel.
 */
export function cellFitWidth(
  sheet: Sheet,
  styles: StyleTable,
  dateSystem: 1900 | 1904,
  row: number,
  col: number,
): number {
  const cell = sheet.cells.get(row)?.get(col);
  if (!hasContent(cell) || sheet.hiddenRows.has(row) || mergeAt(sheet, row, col)) return 0;
  const style = getStyle(styles, cell?.style);
  const drawn = cellText(cell, style, null, MAX_COL_WIDTH, 1, dateSystem, undefined);
  if (!drawn) return 0;
  const longest = drawn.text
    .split('\n')
    .reduce((most, line) => Math.max(most, measureText(line, drawn.font)), 0);
  return Math.ceil(longest) + 2 * textPad(1) + drawn.indent + 1;
}

/** The width a column needs to show everything in it on one line, or null when it's empty. */
export function fitWidth(
  sheet: Sheet,
  styles: StyleTable,
  dateSystem: 1900 | 1904,
  col: number,
): number | null {
  let widest = 0;
  for (const row of sheet.cells.keys())
    widest = Math.max(widest, cellFitWidth(sheet, styles, dateSystem, row, col));
  return widest ? Math.min(MAX_COL_WIDTH, widest) : null;
}

/**
 * The height a row needs for its tallest text, wrapped text taking as many
 * lines as its column makes; null when that's the sheet's default.
 */
export function fitHeight(
  sheet: Sheet,
  styles: StyleTable,
  dateSystem: 1900 | 1904,
  row: number,
): number | null {
  let tallest = 0;
  for (const [col, cell] of sheet.cells.get(row) ?? []) {
    if (!hasContent(cell) || mergeAt(sheet, row, col)) continue;
    const style = getStyle(styles, cell.style);
    const width = sheet.colWidths.get(col) ?? sheet.defaultColWidth;
    const drawn = cellText(cell, style, null, width, 1, dateSystem, undefined);
    const line = lineHeightFor(style.fontSize);
    const lines =
      drawn && style.wrap
        ? wrappedLines(drawn.text, drawn.font, width - 2 * textPad(1) - drawn.indent)
        : (drawn?.text.split('\n').length ?? 1);
    tallest = Math.max(tallest, line * lines);
  }
  if (!tallest) {
    const rowStyle = sheet.rowStyles.get(row);
    tallest = lineHeightFor(getStyle(styles, rowStyle).fontSize);
  }
  const height = Math.min(MAX_ROW_HEIGHT, tallest);
  return height === sheet.defaultRowHeight ? null : height;
}

/**
 * AutoFit: sizes each row or column to its contents, in one undoable
 * step, as double-clicking a header boundary does. Empty columns keep
 * their width; hidden ones stay hidden.
 */
export function autoFit(store: SheetsStore, axis: LineAxis, spans: readonly Span[]): void {
  const state = store.getState();
  const { workbook } = state.engine;
  const sheet = sheetById(workbook, state.activeSheet);
  if (!sheet) return;
  const dateSystem = workbook.date1904 ? 1904 : 1900;
  const hidden = axis === 'cols' ? sheet.hiddenCols : sheet.hiddenRows;
  // Every row or column at once: only those with something in them.
  const indices = wholeAxis(spans, axis)
    ? axis === 'rows'
      ? [...sheet.cells.keys()]
      : [...new Set([...sheet.cells.values()].flatMap((cols) => [...cols.keys()]))]
    : [...each(spans)];
  state.transact(axis === 'cols' ? 'AutoFit Column Width' : 'AutoFit Row Height', (tx) => {
    for (const index of indices) {
      if (hidden.has(index)) continue;
      if (axis === 'cols') {
        const width = fitWidth(sheet, workbook.styles, dateSystem, index);
        if (width !== null) tx.setColWidth(sheet.id, index, width);
      } else tx.setRowHeight(sheet.id, index, fitHeight(sheet, workbook.styles, dateSystem, index));
    }
  });
}
