import {
  intersect,
  MAX_COLS,
  MAX_ROWS,
  rangeContains,
  type CellRef,
  type RangeRef,
} from '../../shared/model/address';
import { getCell, rowCells, rowsIn, usedRange, type Cell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { isCellError, type CellValue } from '../../shared/model/values';
import { translateFormula } from '../../shared/engine/translate';
import { currentRegion } from '../../shared/store/navigate';

/** What Go To Special selects. */
export type SpecialKind =
  | 'constants'
  | 'formulas'
  | 'blanks'
  | 'region'
  | 'array'
  | 'rowDiffs'
  | 'colDiffs'
  | 'lastCell'
  | 'visible'
  | 'notes'
  | 'conditionalFormats'
  | 'validation';

/** The kinds of value Constants and Formulas pick, Excel's four boxes under Formulas. */
export interface ValueKinds {
  numbers: boolean;
  text: boolean;
  logicals: boolean;
  errors: boolean;
}

export const ALL_VALUES: ValueKinds = { numbers: true, text: true, logicals: true, errors: true };

const valueKindOf = (value: CellValue): keyof ValueKinds | undefined => {
  if (typeof value === 'number') return 'numbers';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'boolean') return 'logicals';
  if (isCellError(value)) return 'errors';
  return undefined;
};

/**
 * Cells as the fewest ranges: runs along each row, then runs of rows with
 * the same columns merged into blocks.
 */
export function cellsToRanges(cells: readonly CellRef[]): RangeRef[] {
  const byRow = new Map<number, number[]>();
  for (const { row, col } of cells) {
    const cols = byRow.get(row) ?? [];
    cols.push(col);
    byRow.set(row, cols);
  }
  const ranges: RangeRef[] = [];
  /** The blocks still growing downwards, by their columns. */
  let open = new Map<string, RangeRef>();
  for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
    const cols = [...new Set(byRow.get(row))].sort((a, b) => a - b);
    const runs: [number, number][] = [];
    for (const col of cols) {
      const last = runs.at(-1);
      if (last?.[1] === col - 1) last[1] = col;
      else runs.push([col, col]);
    }
    const next = new Map<string, RangeRef>();
    for (const [left, right] of runs) {
      const key = `${String(left)}:${String(right)}`;
      const block = open.get(key);
      if (block?.bottom === row - 1) {
        block.bottom = row;
        open.delete(key);
        next.set(key, block);
      } else {
        const range = { top: row, left, bottom: row, right };
        ranges.push(range);
        next.set(key, range);
      }
    }
    open = next;
  }
  return ranges;
}

/** Ranges cut to the sheet's used range, as Excel searches a whole sheet or column. */
function withinUsed(sheet: Sheet, area: readonly RangeRef[]): RangeRef[] {
  const used = usedRange(sheet);
  if (!used) return [];
  return area.flatMap((range) => intersect(range, used) ?? []);
}

/** The stored cells inside `area`, row by row. */
function storedIn(sheet: Sheet, area: readonly RangeRef[]): [CellRef, Cell][] {
  const found: [CellRef, Cell][] = [];
  for (const row of rowsIn(sheet))
    for (const [col, cell] of rowCells(sheet, row))
      if (area.some((range) => rangeContains(range, row, col))) found.push([{ row, col }, cell]);
  return found;
}

/** The array a cell belongs to, spilled from it or into it. */
function arrayAt(sheet: Sheet, at: CellRef): RangeRef | undefined {
  const cell = getCell(sheet, at.row, at.col);
  const anchor = cell?.spillFrom ?? (cell?.spill ? at : undefined);
  const spill = anchor && getCell(sheet, anchor.row, anchor.col)?.spill;
  if (!anchor || !spill) return undefined;
  return {
    top: anchor.row,
    left: anchor.col,
    bottom: anchor.row + spill.rows - 1,
    right: anchor.col + spill.cols - 1,
  };
}

/** Whether a cell holds the same as the cell it's compared with, as Row and Column Differences ask. */
function sameAs(sheet: Sheet, at: CellRef, model: CellRef): boolean {
  const cell = getCell(sheet, at.row, at.col);
  const other = getCell(sheet, model.row, model.col);
  if (cell?.formula !== undefined || other?.formula !== undefined) {
    if (cell?.formula === undefined || other?.formula === undefined) return false;
    const moved = translateFormula(other.formula, at.row - model.row, at.col - model.col);
    return moved === cell.formula;
  }
  return (cell?.value ?? null) === (other?.value ?? null);
}

/** Every cell of the ranges, cut to the used range. */
function* cellsOf(sheet: Sheet, area: readonly RangeRef[]): Generator<CellRef> {
  for (const range of withinUsed(sheet, area))
    for (let row = range.top; row <= range.bottom; row++)
      for (let col = range.left; col <= range.right; col++) yield { row, col };
}

/** The parts of `ranges` inside `area`, each once. */
function within(area: readonly RangeRef[], ranges: readonly RangeRef[]): RangeRef[] {
  const seen = new Set<string>();
  return area
    .flatMap((part) => ranges.flatMap((range) => intersect(part, range) ?? []))
    .filter((range) => {
      const key = `${String(range.top)},${String(range.left)},${String(range.bottom)},${String(range.right)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/**
 * The ranges Go To Special selects, searching `area` (the selection, or
 * the whole sheet when one cell is selected), or an empty list when no
 * cell qualifies.
 */
export function specialCells(
  sheet: Sheet,
  kind: SpecialKind,
  area: readonly RangeRef[],
  active: CellRef,
  values: ValueKinds = ALL_VALUES,
): RangeRef[] {
  switch (kind) {
    case 'constants':
    case 'formulas': {
      const cells = storedIn(sheet, area).filter(([, cell]) => {
        if ((cell.formula !== undefined) !== (kind === 'formulas') || cell.spillFrom) return false;
        const of = valueKindOf(cell.value);
        return of !== undefined && values[of];
      });
      return cellsToRanges(cells.map(([at]) => at));
    }
    case 'blanks': {
      const cells: CellRef[] = [];
      for (const at of cellsOf(sheet, area)) {
        const cell = getCell(sheet, at.row, at.col);
        if (!cell || (cell.value === null && cell.formula === undefined && !cell.spillFrom))
          cells.push(at);
      }
      return cellsToRanges(cells);
    }
    case 'region': {
      const region = currentRegion(sheet, active.row, active.col);
      return [
        region ?? { top: active.row, left: active.col, bottom: active.row, right: active.col },
      ];
    }
    case 'array': {
      const array = arrayAt(sheet, active);
      return array ? [array] : [];
    }
    case 'rowDiffs':
    case 'colDiffs': {
      const cells: CellRef[] = [];
      for (const at of cellsOf(sheet, area)) {
        const model =
          kind === 'rowDiffs' ? { row: at.row, col: active.col } : { row: active.row, col: at.col };
        if (!sameAs(sheet, at, model)) cells.push(at);
      }
      return cellsToRanges(cells);
    }
    case 'lastCell': {
      const used = usedRange(sheet);
      return [
        used
          ? { top: used.bottom, left: used.right, bottom: used.bottom, right: used.right }
          : { top: 0, left: 0, bottom: 0, right: 0 },
      ];
    }
    case 'visible':
      return visibleParts(sheet, area);
    case 'notes':
      return within(
        area,
        (sheet.notes ?? []).map(({ row, col }) => ({
          top: row,
          left: col,
          bottom: row,
          right: col,
        })),
      );
    case 'conditionalFormats':
      return within(
        area,
        (sheet.conditionalFormats ?? []).flatMap((rule) => rule.ranges),
      );
    case 'validation':
      return within(
        area,
        (sheet.validations ?? []).flatMap((rule) => rule.ranges),
      );
  }
}

/** Runs of indexes from `start` to `end` not in `hidden`. */
function shownRuns(start: number, end: number, hidden: ReadonlySet<number>): [number, number][] {
  const runs: [number, number][] = [];
  const skipped = [...hidden]
    .filter((index) => index >= start && index <= end)
    .sort((a, b) => a - b);
  let from = start;
  for (const index of skipped) {
    if (index > from) runs.push([from, index - 1]);
    from = index + 1;
  }
  if (from <= end) runs.push([from, end]);
  return runs;
}

/** Visible Cells Only: the ranges with hidden rows and columns cut out. */
export function visibleParts(sheet: Sheet, area: readonly RangeRef[]): RangeRef[] {
  return area.flatMap((range) => {
    const rows = shownRuns(range.top, Math.min(range.bottom, MAX_ROWS - 1), sheet.hiddenRows);
    const cols = shownRuns(range.left, Math.min(range.right, MAX_COLS - 1), sheet.hiddenCols);
    return rows.flatMap(([top, bottom]) =>
      cols.map(([left, right]) => ({ top, left, bottom, right })),
    );
  });
}
