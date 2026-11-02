import type { AutoFilter } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import type { SheetPatch } from '../../shared/store/tx';

import { growFilterRange } from './applyFilter';

/**
 * Which AutoFilter a filter command works on: the sheet's own, or, given
 * a table's id, the one a table keeps under its header row. A table's
 * range is the table's, so it never grows over rows typed under it.
 */

/** The sheet's AutoFilter, or table `table`'s carrying the table's sort. */
export function ownedFilter(sheet: Sheet, table?: number): AutoFilter | undefined {
  if (table === undefined) return sheet.autoFilter;
  const owner = sheet.tables?.find((each) => each.id === table);
  if (!owner?.autoFilter) return undefined;
  return owner.sort ? { ...owner.autoFilter, sort: owner.sort } : owner.autoFilter;
}

/** The filter's range as its drop-downs read it: grown when it's the sheet's. */
export function ownedRange(sheet: Sheet, filter: AutoFilter, table?: number): AutoFilter {
  return table === undefined ? { ...filter, range: growFilterRange(sheet, filter.range) } : filter;
}

/** The sheet change that puts `filter` on the sheet, or on table `table` (its sort stays the table's). */
export function filterPatch(
  sheet: Sheet,
  filter: AutoFilter | undefined,
  table?: number,
): SheetPatch {
  if (table === undefined) return { autoFilter: filter };
  const tables = (sheet.tables ?? []).map((each) => {
    if (each.id !== table) return each;
    const next = { ...each };
    if (filter) next.autoFilter = { range: filter.range, columns: filter.columns };
    else delete next.autoFilter;
    return next;
  });
  return { tables };
}

/** The table a filter dialog's JSON target names, if it names one. */
export function tableOf(target: string | null): number | undefined {
  if (!target) return undefined;
  try {
    const value: unknown = JSON.parse(target);
    if (typeof value === 'object' && value !== null && 'table' in value) {
      const { table } = value;
      return typeof table === 'number' ? table : undefined;
    }
  } catch {
    // Not a filter dialog's target.
  }
  return undefined;
}
