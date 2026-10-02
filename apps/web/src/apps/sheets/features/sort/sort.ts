import type { ColorTheme } from '@/components/office/color';

import type { CellInput } from '../../shared/engine/engine';
import { translateFormula } from '../../shared/engine/translate';
import { rangesOverlap, rangeWithin, type RangeRef } from '../../shared/model/address';
import { getCell, isEmptyCell, putCell, removeCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { SortCondition, SortState } from '../../shared/model/sort';
import type { Color, StyleTable } from '../../shared/model/styles';
import type { CellValue } from '../../shared/model/values';

import { cellStyle, fillColor, sameColor } from './colors';
import { valueComparer } from './compare';
import type { SortTarget } from './region';

/** Excel's message when a sort would move part of an array formula's result. */
export const ARRAY_MESSAGE = "You can't change part of an array.";

/** Excel's message when merged cells would be split apart by a sort. */
export const MERGED_MESSAGE = 'To do this, all the merged cells need to be the same size.';

/** The icon conditional formatting shows in a cell. */
export interface CellIcon {
  iconSet: string;
  iconId: number;
}

/** What sorting needs beyond the sheet. */
export interface SortOptions {
  styles: StyleTable;
  theme: ColorTheme;
  /** The icon a conditional format shows in a cell, for Sort On Conditional Formatting Icon. */
  iconAt?: (row: number, col: number) => CellIcon | undefined;
  /**
   * The fill and font colours a conditional format paints a cell, which
   * Sort On Cell Color and Font Color go by ahead of the cell's own.
   */
  formatAt?: (row: number, col: number) => { fill?: Color | null; font?: Color | null } | undefined;
}

/** One cell's new content after a sort. */
export interface SortedCell {
  row: number;
  col: number;
  /** The constant or formula (its references moved with it); null leaves the cell empty. */
  input: CellInput;
  /** The style id it takes with it; undefined is Normal. */
  style: number | undefined;
}

/** What a sort changes, for the host to apply in one undoable step. */
export interface SortResult {
  /** For each sorted row (column, sorting left to right), top to bottom, the one it came from. */
  order: { from: number; to: number }[];
  /** The cells of every line that moved, which `applySortResult` writes. */
  cells: SortedCell[];
  /** The merged areas of the sheet once sorted. */
  merges: RangeRef[];
  /** The sort as the sheet remembers it. */
  state: SortState;
}

/** One level of a sort: each line's key, and how two keys compare. */
interface Level {
  key: (line: number) => CellValue;
  compare: (a: CellValue, b: CellValue) => number;
}

/** Matching keys rank 0 and go on top, or on the bottom when `descending`. */
const rank = (descending: boolean) => (a: CellValue, b: CellValue) =>
  (descending ? -1 : 1) * (Number(a) - Number(b));

function sortLevel(
  sheet: Sheet,
  state: SortState,
  condition: SortCondition,
  options: SortOptions,
): Level {
  const at = (line: number): [number, number] =>
    state.byColumns ? [condition.ref.top, line] : [line, condition.ref.left];
  switch (condition.sortBy) {
    case 'value':
      return {
        key: (line) => getCell(sheet, ...at(line))?.value ?? null,
        compare: valueComparer({
          descending: condition.descending,
          caseSensitive: state.caseSensitive,
          customList: condition.customList,
        }),
      };
    case 'cellColor':
    case 'fontColor': {
      const target = condition.color ?? null;
      const font = condition.sortBy === 'fontColor';
      const colorOf = (row: number, col: number): Color | null => {
        const painted = options.formatAt?.(row, col);
        const shown = painted && (font ? painted.font : painted.fill);
        if (shown !== undefined) return shown;
        const style = cellStyle(sheet, row, col, options.styles);
        return font ? style.fontColor : fillColor(style);
      };
      return {
        key: (line) => (sameColor(colorOf(...at(line)), target, options.theme) ? 0 : 1),
        compare: rank(condition.descending),
      };
    }
    case 'icon':
      return {
        key: (line) => {
          const icon = options.iconAt?.(...at(line));
          const match =
            condition.iconId === undefined
              ? icon === undefined
              : icon?.iconSet === condition.iconSet && icon?.iconId === condition.iconId;
          return match ? 0 : 1;
        },
        compare: rank(condition.descending),
      };
  }
}

function sortedLines(
  sheet: Sheet,
  state: SortState,
  lines: number[],
  options: SortOptions,
): number[] {
  const levels = state.conditions.map((condition) => sortLevel(sheet, state, condition, options));
  const keys = lines.map((line) => levels.map((level) => level.key(line)));
  const indices = lines.map((_, i) => i);
  // Array.prototype.sort is stable, so ties keep their order as in Excel.
  indices.sort((a, b) => {
    for (let level = 0; level < levels.length; level++) {
      const diff = levels[level]?.compare(keys[a]?.[level] ?? null, keys[b]?.[level] ?? null) ?? 0;
      if (diff) return diff;
    }
    return 0;
  });
  return indices.map((i) => lines[i] ?? 0);
}

/**
 * Sorts `state.range` (the data, less any header) by `state.conditions`,
 * as Data > Sort does. Rows (columns, sorting left to right) move whole
 * within the range, values, formulas and formatting together; formulas'
 * relative references move with them. Hidden rows stay where they are.
 * Nothing changes until the result is applied.
 */
export function sortRange(
  sheet: Sheet,
  state: SortState,
  options: SortOptions,
): SortResult | { error: string } {
  const { range, byColumns } = state;
  for (let row = range.top; row <= range.bottom; row++) {
    const cols = sheet.cells.get(row);
    if (!cols) continue;
    for (const [col, cell] of cols)
      if (col >= range.left && col <= range.right && (cell.spill || cell.spillFrom))
        return { error: ARRAY_MESSAGE };
  }
  const moving: RangeRef[] = [];
  for (const merge of sheet.merges) {
    if (!rangesOverlap(merge, range)) continue;
    const across = byColumns ? merge.right > merge.left : merge.bottom > merge.top;
    if (across || !rangeWithin(merge, range)) return { error: MERGED_MESSAGE };
    moving.push(merge);
  }

  const first = byColumns ? range.left : range.top;
  const last = byColumns ? range.right : range.bottom;
  const hidden = byColumns ? sheet.hiddenCols : sheet.hiddenRows;
  const lines: number[] = [];
  for (let line = first; line <= last; line++) if (!hidden.has(line)) lines.push(line);
  const sorted = sortedLines(sheet, state, lines, options);

  const order = lines.map((to, i) => ({ from: sorted[i] ?? to, to }));
  const cells: SortedCell[] = [];
  const [crossFirst, crossLast] = byColumns ? [range.top, range.bottom] : [range.left, range.right];
  for (const { from, to } of order) {
    if (from === to) continue;
    for (let cross = crossFirst; cross <= crossLast; cross++) {
      const [srcRow, srcCol, row, col] = byColumns
        ? [cross, from, cross, to]
        : [from, cross, to, cross];
      const cell = getCell(sheet, srcRow, srcCol);
      const input: CellInput =
        cell?.formula !== undefined
          ? { formula: translateFormula(cell.formula, row - srcRow, col - srcCol) }
          : (cell?.value ?? null);
      cells.push({ row, col, input, style: cell?.style });
    }
  }

  const moved = new Map(order.map(({ from, to }) => [from, to]));
  const merges = sheet.merges.map((merge) => {
    if (!moving.includes(merge)) return merge;
    const line = byColumns ? merge.left : merge.top;
    const to = moved.get(line) ?? line;
    return byColumns ? { ...merge, left: to, right: to } : { ...merge, top: to, bottom: to };
  });

  return { order, cells, merges, state };
}

/**
 * Writes a sort's result to the sheet: each cell's content through
 * `setCell` (the engine's, so formulas recalculate), then its style and
 * the merges, and remembers the sort on the table or AutoFilter sorted,
 * else the sheet. Run it inside one engine batch.
 */
export function applySortResult(
  sheet: Sheet,
  result: SortResult,
  setCell: (row: number, col: number, input: CellInput) => void,
  owner?: SortTarget['owner'],
): void {
  for (const { row, col, input, style } of result.cells) {
    setCell(row, col, input);
    const cell = getCell(sheet, row, col);
    if (cell) {
      const next = { ...cell };
      if (style === undefined) delete next.style;
      else next.style = style;
      if (isEmptyCell(next)) removeCell(sheet, row, col);
      else putCell(sheet, row, col, next);
    } else if (style !== undefined) putCell(sheet, row, col, { value: null, style });
  }
  sheet.merges = result.merges;
  if (owner?.kind === 'table') owner.table.sort = result.state;
  else if (owner?.kind === 'autoFilter' && sheet.autoFilter) sheet.autoFilter.sort = result.state;
  else sheet.sortState = result.state;
}
