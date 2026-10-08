import { MAX_ROWS } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import { forEachCellIn, hasContent } from '../../shared/model/cells';
import { createAutoFilter } from '../../shared/model/filter';
import type { Table } from '../../shared/model/table';

import { filterRange } from './edits';
import type { TableEdit } from './totals';

/**
 * Table Design's Header Row: off, the header cells are cleared and the
 * table starts at its data (its filter buttons go with them); on, the
 * column names go back in the row above, which is shifted down first over
 * the table's columns when anything is in it.
 */
export function setHeaderRow(
  sheet: Sheet,
  table: Table,
  on: boolean,
): TableEdit | { error: string } {
  if (on === table.headerRow) return { table, cells: [] };
  const { range } = table;
  if (!on) {
    const next: Table = { ...table, headerRow: false, range: { ...range, top: range.top + 1 } };
    delete next.autoFilter;
    delete next.sort;
    const cells = table.columns.map((_, i) => ({
      row: range.top,
      col: range.left + i,
      input: null,
    }));
    return { table: next, cells };
  }
  const above = range.top - 1;
  const hit = { full: above < 0 };
  if (above >= 0)
    forEachCellIn(sheet, { ...range, top: above, bottom: above }, (cell) => {
      hit.full = hasContent(cell);
      return !hit.full;
    });
  if (hit.full && range.bottom >= MAX_ROWS - 1)
    return { error: "Microsoft Excel can't insert a header row at the end of the sheet." };
  // With the row above taken (or none), the table moves down a row to make room.
  const top = hit.full ? range.top : above;
  const bottom = hit.full ? range.bottom + 1 : range.bottom;
  const next: Table = { ...table, headerRow: true, range: { ...range, top, bottom } };
  next.autoFilter = createAutoFilter(filterRange(next));
  const cells = table.columns.map((column, i) => ({
    row: top,
    col: range.left + i,
    input: column.name,
  }));
  return hit.full
    ? {
        table: next,
        cells,
        shift: { row: range.top, left: range.left, right: range.right, count: 1 },
      }
    : { table: next, cells };
}
