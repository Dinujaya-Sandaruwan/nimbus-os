import type { MenuEntry } from '@/shell/menu/types';

import { rangeContains } from '../../shared/model/address';
import type { FilterCriteria } from '../../shared/model/filter';
import { tableAt } from '../../shared/model/table';
import { showAlert } from '../../shared/store/alert';
import { currentRegion } from '../../shared/store/navigate';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { applyAutoFilter, setColumnFilter, showFilterResult } from './applyFilter';
import { cellFillColor, cellFontColor, cellLook } from './cellLook';
import {
  commitFilter,
  filterContextOf,
  NO_FILTER_RANGE_MESSAGE,
  reapplyFilter,
} from './filterCommands';
import { ownedFilter, ownedRange } from './owner';

/** What the right-click Filter menu filters the active cell's column by. */
export type SelectedCellFilter = 'value' | 'cellColor' | 'fontColor';

/**
 * Filter > Filter by Selected Cell's Value, Color or Font Color: filters
 * the active cell's column to what that cell shows. The filter is the
 * table's when the cell is in one with its buttons showing, else the
 * sheet's, which is turned on over the current region when it is off or
 * elsewhere.
 */
export function filterBySelectedCell(store: SheetsStore, by: SelectedCellFilter): void {
  const sheet = activeSheetOf(store.getState());
  const { row, col } = store.getState().selection.active;
  const ctx = filterContextOf(store);
  const table = tableAt(sheet.tables, row, col);
  const tableId = table?.autoFilter ? table.id : undefined;
  let filter = ownedFilter(sheet, tableId);
  if (filter && tableId === undefined) filter = ownedRange(sheet, filter);
  if (!filter || !rangeContains(filter.range, row, col)) {
    const region = currentRegion(sheet, row, col);
    if (!region || region.bottom === region.top) {
      showAlert(store, NO_FILTER_RANGE_MESSAGE);
      return;
    }
    filter = { range: { ...region }, columns: [] };
  }
  if (row === filter.range.top) return;
  const look = cellLook(sheet, row, col, ctx);
  const criteria: FilterCriteria =
    by === 'cellColor'
      ? { kind: 'color', cellColor: true, color: cellFillColor(sheet, row, col, ctx) }
      : by === 'fontColor'
        ? { kind: 'color', cellColor: false, color: cellFontColor(sheet, row, col, ctx) }
        : look.date
          ? {
              kind: 'values',
              values: [],
              blank: false,
              dates: [
                {
                  grouping: 'day',
                  year: look.date.year,
                  month: look.date.month,
                  day: look.date.day,
                },
              ],
            }
          : { kind: 'values', values: look.text ? [look.text] : [], blank: !look.text, dates: [] };
  const next = setColumnFilter(filter, col - filter.range.left, criteria);
  const result = applyAutoFilter(sheet, next, ctx);
  commitFilter(
    store,
    'Filter',
    sheet,
    result.filter,
    (draft) => showFilterResult(draft, result),
    undefined,
    tableId,
  );
}

/** The cell right-click menu's Filter entries. */
export function selectedCellFilterMenu(store: SheetsStore): MenuEntry[] {
  return [
    {
      label: 'Reapply',
      disabled: !activeSheetOf(store.getState()).autoFilter,
      onSelect: () => reapplyFilter(store),
    },
    { type: 'separator' },
    {
      label: 'Filter by Selected Cell’s Value',
      onSelect: () => filterBySelectedCell(store, 'value'),
    },
    {
      label: 'Filter by Selected Cell’s Color',
      onSelect: () => filterBySelectedCell(store, 'cellColor'),
    },
    {
      label: 'Filter by Selected Cell’s Font Color',
      onSelect: () => filterBySelectedCell(store, 'fontColor'),
    },
  ];
}
