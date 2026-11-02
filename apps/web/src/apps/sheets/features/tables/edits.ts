import type { RangeRef } from '../../shared/model/address';
import type { CellInput } from '../../shared/engine/engine';
import { createAutoFilter } from '../../shared/model/filter';
import type { Table } from '../../shared/model/table';

/** A cell for the engine to set (`Engine.setCell`): a constant, or `{ formula }`. */
export interface CellWrite {
  row: number;
  col: number;
  input: CellInput;
}

/**
 * Cells to shift, as Insert > Shift cells down or Delete > Shift cells up
 * does over columns `left` to `right`: `count` rows at row `row`.
 */
export interface CellShift {
  row: number;
  left: number;
  right: number;
  count: number;
}

/** The header row and data of a table: the range its filter buttons cover. */
export function filterRange(table: Pick<Table, 'range' | 'totalsRow'>): RangeRef {
  const { range } = table;
  return { ...range, bottom: Math.max(range.top, range.bottom - (table.totalsRow ? 1 : 0)) };
}

/**
 * `table` over `range`, its filter buttons following: a filter keeps its
 * columns' criteria while the table's left edge stays put.
 */
export function withRange(table: Table, range: RangeRef, totalsRow = table.totalsRow): Table {
  const next: Table = { ...table, range, totalsRow };
  if (table.autoFilter) {
    const area = filterRange(next);
    next.autoFilter =
      table.autoFilter.range.left === area.left && table.headerRow
        ? { ...table.autoFilter, range: area }
        : createAutoFilter(area);
  }
  return next;
}
