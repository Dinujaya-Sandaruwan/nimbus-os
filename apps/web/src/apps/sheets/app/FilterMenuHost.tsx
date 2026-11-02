import { useMemo } from 'react';

import {
  CUSTOM_FILTER,
  FilterMenu,
  TOP10_FILTER,
  columnChecklist,
  columnColors,
  columnName,
  filterButtonState,
  filterColumn,
  filterContextOf,
  ownedFilter,
  ownedRange,
  tableOf,
  type MenuSort,
} from '../features/filter';
import { applySort, openSortDialog } from '../features/sort';
import { createSortState, valueCondition, type SortCondition } from '../shared/model/sort';
import { activeSheetOf, useSheets, useSheetsStore, type SheetsStore } from '../shared/store/store';

/** Where a filter button opened its drop-down, and for which column. */
interface MenuAt {
  col: number;
  x: number;
  y: number;
}

function menuAt(target: string | null): MenuAt | null {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    if (typeof value !== 'object' || value === null) return null;
    const { col, x, y } = value as Partial<MenuAt>;
    return typeof col === 'number' && typeof x === 'number' && typeof y === 'number'
      ? { col, x, y }
      : null;
  } catch {
    return null;
  }
}

/** Sorts an AutoFilter's data by column `col` (from 0), as the drop-down's sorts do; a table's with `table`. */
function sortFilterColumn(store: SheetsStore, col: number, sort: MenuSort, table?: number): void {
  const sheet = activeSheetOf(store.getState());
  const filter = ownedFilter(sheet, table);
  const owner = table === undefined ? undefined : sheet.tables?.find((each) => each.id === table);
  if (!filter || (table !== undefined && !owner)) return;
  const data = { ...filter.range, top: filter.range.top + 1 };
  if (data.bottom < data.top) return;
  const key = { ...data, left: data.left + col, right: data.left + col };
  let condition: SortCondition;
  if (sort.by === 'value') condition = valueCondition(key, sort.descending);
  else if (sort.by === 'icon')
    condition = {
      ...valueCondition(key),
      sortBy: 'icon',
      iconSet: sort.iconSet,
      ...(sort.iconId === undefined ? {} : { iconId: sort.iconId }),
    };
  else condition = { ...valueCondition(key), sortBy: sort.by, color: sort.color };
  applySort(
    store,
    createSortState(data, [condition]),
    owner ? { kind: 'table', table: owner } : { kind: 'autoFilter' },
  );
}

/**
 * A filter button's drop-down, as the dialog host shows it: the filter
 * feature's menu, with its sorts done by the sort feature.
 */
export function FilterMenuHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const sheet = useSheets(activeSheetOf);
  const at = useMemo(() => menuAt(target), [target]);
  const table = tableOf(target);
  const column = useMemo(() => {
    const filter = ownedFilter(sheet, table);
    if (!filter || !at) return null;
    const ctx = filterContextOf(store);
    const grown = ownedRange(sheet, filter, table);
    const name = columnName(sheet, filter, at.col, ctx);
    return {
      name,
      checklist: columnChecklist(sheet, grown, at.col, ctx),
      colors: columnColors(sheet, grown, at.col, ctx),
      criteria: filter.columns.find((each) => each.col === at.col)?.criteria,
      sort: filterButtonState(filter, at.col, name).sort,
    };
  }, [store, sheet, at, table]);
  if (!at || !column) return null;
  const { col } = at;
  const open = (dialog: string, extra: object = {}) =>
    store
      .getState()
      .openDialog(
        dialog,
        JSON.stringify({ col, ...(table === undefined ? {} : { table }), ...extra }),
      );
  return (
    <FilterMenu
      position={{ x: at.x, y: at.y }}
      column={column.name}
      checklist={column.checklist}
      colors={column.colors}
      {...(column.criteria ? { criteria: column.criteria } : {})}
      {...(column.sort ? { sort: column.sort } : {})}
      onClose={onClose}
      onFilter={(criteria) => {
        onClose();
        filterColumn(store, col, criteria, table);
      }}
      onSort={(sort) => {
        onClose();
        sortFilterColumn(store, col, sort, table);
      }}
      onCustomSort={() => {
        onClose();
        openSortDialog(store);
      }}
      onCustom={(preset) => open(CUSTOM_FILTER, { preset })}
      onTop10={() => open(TOP10_FILTER)}
    />
  );
}
