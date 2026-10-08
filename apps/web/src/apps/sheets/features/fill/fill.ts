import { translateFormula } from '../../shared/engine/translate';
import { formatKind } from '../../shared/format/formatCode';
import { MAX_COLS, MAX_ROWS, type RangeRef } from '../../shared/model/address';
import { getCell, usedRange } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { isWholeColumns, isWholeRows } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import type { Tx } from '../../shared/store/tx';

import { extendLine, type FillItem, type FillMode, type Source } from './series';

/** Opens Home > Fill > Series. */
export const SERIES_DIALOG = 'fillSeries';

/** Which way cells fill from the ones they extend. */
export type FillWay = 'down' | 'right' | 'up' | 'left';

/** A cell's place on the sheet. */
interface At {
  row: number;
  col: number;
}

const vertical = (way: FillWay) => way === 'down' || way === 'up';
const backward = (way: FillWay) => way === 'up' || way === 'left';

/** Whether a row is hidden by a filter, so filling passes it by as Excel does. */
const filteredOut = (sheet: Sheet, row: number) => sheet.filteredRows?.has(row) ?? false;

/** A cell read as a source for AutoFill. */
export function sourceAt(tx: Tx, sheet: Sheet, row: number, col: number): Source {
  const cell = getCell(sheet, row, col);
  const style = getStyle(tx.workbook.styles, styleIdAt(sheet, row, col));
  return {
    value: cell?.value ?? null,
    ...(cell?.formula !== undefined && { formula: cell.formula }),
    ...(formatKind(style.numFmt) === 'date' && { date: true }),
  };
}

/** Writes one filled cell: its contents, and the formatting of the cell it came from. */
export function writeItem(tx: Tx, sheet: Sheet, item: FillItem, from: At, to: At): void {
  const cell = getCell(sheet, from.row, from.col);
  const input =
    item.value !== undefined
      ? item.value
      : cell?.formula !== undefined
        ? { formula: translateFormula(cell.formula, to.row - from.row, to.col - from.col) }
        : (cell?.value ?? null);
  const style = styleIdAt(sheet, from.row, from.col);
  tx.setCell(sheet.id, to.row, to.col, input);
  tx.setStyleId(sheet.id, to.row, to.col, style);
}

/**
 * Fills `count` cells past `source` one way, as dragging its fill handle
 * does: each line across the source (each column, filling down or up)
 * carries on its own series, rows a filter hid passed by.
 */
export function autoFill(
  tx: Tx,
  sheet: Sheet,
  source: RangeRef,
  way: FillWay,
  count: number,
  mode: FillMode = 'auto',
): void {
  const down = vertical(way);
  const [crossFirst, crossLast] = down ? [source.left, source.right] : [source.top, source.bottom];
  const [first, last] = down ? [source.top, source.bottom] : [source.left, source.right];
  const along: number[] = [];
  const limit = down ? MAX_ROWS : MAX_COLS;
  for (let i = 1; i <= count; i++) {
    const at = backward(way) ? first - i : last + i;
    if (at < 0 || at >= limit) break;
    if (!(down && filteredOut(sheet, at))) along.push(at);
  }
  const lines: number[] = [];
  for (let line = first; line <= last; line++)
    if (!(down && filteredOut(sheet, line))) lines.push(line);
  for (let cross = crossFirst; cross <= crossLast; cross++) {
    if (!down && filteredOut(sheet, cross)) continue;
    const place = (at: number): At => (down ? { row: at, col: cross } : { row: cross, col: at });
    const sources = lines.map((line) => {
      const { row, col } = place(line);
      return sourceAt(tx, sheet, row, col);
    });
    const items = extendLine(sources, along.length, backward(way), mode);
    items.forEach((item, i) => {
      const from = place(lines[item.from] ?? first);
      writeItem(tx, sheet, item, from, place(along[i] ?? 0));
    });
  }
}

/** A range cut down to the sheet's used part when it spans whole rows or columns. */
function inUse(sheet: Sheet, range: RangeRef): RangeRef | undefined {
  if (!isWholeRows(range) && !isWholeColumns(range)) return range;
  const used = usedRange(sheet);
  if (!used) return undefined;
  const cut = {
    top: range.top,
    left: range.left,
    bottom: isWholeColumns(range) ? Math.min(range.bottom, used.bottom) : range.bottom,
    right: isWholeRows(range) ? Math.min(range.right, used.right) : range.right,
  };
  return cut.bottom < cut.top || cut.right < cut.left ? undefined : cut;
}

const FILL_LABELS: Record<FillWay, string> = {
  down: 'Fill Down',
  right: 'Fill Right',
  up: 'Fill Up',
  left: 'Fill Left',
};

/**
 * Home > Fill > Down, Right, Up or Left (Ctrl+D, Ctrl+R): copies the
 * edge of each selected range across the rest of it, formulas adjusted
 * and formatting too. A range one cell deep copies from the cell
 * beyond its edge instead, as Ctrl+D under a cell does.
 */
export function fillSelection(store: SheetsStore, way: FillWay): void {
  const state = store.getState();
  if (state.edit) return;
  const sheet = activeSheetOf(state);
  state.transact(FILL_LABELS[way], (tx) => {
    for (const whole of state.selection.ranges) {
      const range = inUse(sheet, whole);
      if (!range) continue;
      const down = vertical(way);
      const depth = down ? range.bottom - range.top + 1 : range.right - range.left + 1;
      let source: RangeRef;
      let count = depth - 1;
      if (depth === 1) {
        const edge = {
          up: range.bottom + 1,
          down: range.top - 1,
          left: range.right + 1,
          right: range.left - 1,
        }[way];
        if (edge < 0) continue;
        source = down
          ? { ...range, top: edge, bottom: edge }
          : { ...range, left: edge, right: edge };
        count = 1;
      } else if (way === 'down') source = { ...range, bottom: range.top };
      else if (way === 'up') source = { ...range, top: range.bottom };
      else if (way === 'right') source = { ...range, right: range.left };
      else source = { ...range, left: range.right };
      autoFill(tx, sheet, source, way, count, 'copy');
    }
  });
}

/** Ctrl+D fills down and Ctrl+R fills right, outside the cell editor. */
export function fillKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false;
  if (store.getState().edit) return false;
  if (event.code === 'KeyD') fillSelection(store, 'down');
  else if (event.code === 'KeyR') fillSelection(store, 'right');
  else return false;
  return true;
}
