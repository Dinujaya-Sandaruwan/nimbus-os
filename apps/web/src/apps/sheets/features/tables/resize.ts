import { rangesOverlap, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { Table, TableColumn } from '../../shared/model/table';

import { filterRange, type CellWrite } from './edits';
import { headerText, uniqueHeaders } from './names';
import { totalsInput, type TableEdit } from './totals';

/** Resize Table's refusal, in Excel's words. */
export const RESIZE_ERROR =
  'The headers must remain in the same row, and the resulting table range must overlap the original table range.';

/**
 * Table Design > Resize Table to `range`: columns keep their names by
 * place, new ones take their header cells' text (made unique) and the
 * total row moves to the new last row. Refused, as Excel does, when the
 * header row would move, the new range misses the old one, or it would
 * overlap another table.
 */
export function planResize(
  sheet: Sheet,
  table: Table,
  range: RangeRef,
): TableEdit | { error: string } {
  const old = table.range;
  if ((table.headerRow && range.top !== old.top) || !rangesOverlap(range, old))
    return { error: RESIZE_ERROR };
  const minRows = (table.headerRow ? 1 : 0) + 1 + (table.totalsRow ? 1 : 0);
  if (range.bottom - range.top + 1 < minRows) return { error: RESIZE_ERROR };
  if ((sheet.tables ?? []).some((other) => other !== table && rangesOverlap(other.range, range)))
    return { error: "A table can't overlap another table." };

  const kept = new Map<number, TableColumn>();
  table.columns.forEach((column, i) => {
    const col = old.left + i;
    if (col >= range.left && col <= range.right) kept.set(col, column);
  });
  const fresh: number[] = [];
  for (let col = range.left; col <= range.right; col++) if (!kept.has(col)) fresh.push(col);
  const texts = fresh.map((col) =>
    table.headerRow ? headerText(getCell(sheet, range.top, col)?.value ?? null) : '',
  );
  const names = uniqueHeaders(
    texts,
    [...kept.values()].map((column) => column.name),
  );
  let id = Math.max(0, ...table.columns.map((column) => column.id));
  const cells: CellWrite[] = [];
  fresh.forEach((col, i) => {
    const name = names[i] ?? '';
    kept.set(col, { id: ++id, name });
    const cell = getCell(sheet, range.top, col);
    if (table.headerRow && (cell?.value !== name || cell.formula !== undefined))
      cells.push({ row: range.top, col, input: name });
  });
  const columns = [...kept.entries()].sort(([a], [b]) => a - b).map(([, column]) => column);

  const next: Table = { ...table, range, columns };
  delete next.sort;
  if (table.autoFilter) {
    const shift = old.left - range.left;
    const width = columns.length;
    next.autoFilter = {
      range: filterRange(next),
      columns: table.autoFilter.columns
        .map((column) => ({ ...column, col: column.col + shift }))
        .filter((column) => column.col >= 0 && column.col < width),
    };
  }
  if (table.totalsRow && range.bottom !== old.bottom) {
    table.columns.forEach((_, i) =>
      cells.push({ row: old.bottom, col: old.left + i, input: null }),
    );
    columns.forEach((column, i) =>
      cells.push({ row: range.bottom, col: range.left + i, input: totalsInput(column) }),
    );
  }
  return { table: next, cells };
}
