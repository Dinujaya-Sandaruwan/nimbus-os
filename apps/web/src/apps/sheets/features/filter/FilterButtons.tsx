import type { PaneGeometry } from '../../shared/grid/contracts';
import type { AutoFilter } from '../../shared/model/filter';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { filterButtonState } from './buttonState';
import { FilterButton } from './FilterButton';
import { FILTER_MENU, columnName, columnOf, filterContextOf } from './filterCommands';
import { ownedFilter, tableOf } from './owner';

const SIZE = 16;
const INSET = 2;

/** An AutoFilter with buttons to draw, and the table it belongs to, if one. */
interface Owned {
  filter: AutoFilter;
  table?: number;
}

/** The AutoFilters on a sheet that draw buttons: its own, and those of tables showing a header row. */
function filtersOf(pane: PaneGeometry): Owned[] {
  const { autoFilter, tables = [] } = pane.sheet;
  const owned: Owned[] = autoFilter ? [{ filter: autoFilter }] : [];
  for (const table of tables)
    if (table.headerRow) {
      const filter = ownedFilter(pane.sheet, table.id);
      if (filter) owned.push({ filter, table: table.id });
    }
  return owned;
}

/**
 * The AutoFilters' drop-down buttons, the sheet's and its tables', each in the bottom-right corner of
 * its header cell; pressing one opens the column's drop-down under it. A
 * GridOverlay: the app hands it to the grid.
 */
export function FilterButtons({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  // Header text and the filter's criteria change with the workbook.
  useSheets((state) => state.revision);
  const openTarget = useSheets((state) =>
    state.dialog === FILTER_MENU ? state.dialogTarget : null,
  );
  const open =
    openTarget === null ? null : { col: columnOf(openTarget), table: tableOf(openTarget) };
  const ctx = filterContextOf(store);
  const buttons = [];
  for (const { filter, table } of filtersOf(pane)) {
    const { range } = filter;
    const row = range.top;
    if (row < pane.rows.first || row > pane.rows.last || pane.sheet.hiddenRows.has(row)) continue;
    for (let sheetCol = range.left; sheetCol <= range.right; sheetCol++) {
      if (sheetCol < pane.cols.first || sheetCol > pane.cols.last) continue;
      if (pane.sheet.hiddenCols.has(sheetCol)) continue;
      const col = sheetCol - range.left;
      if (filter.columns.some((column) => column.col === col && column.hiddenButton)) continue;
      const rect = pane.rect({ top: row, left: sheetCol, bottom: row, right: sheetCol });
      const state = filterButtonState(filter, col, columnName(pane.sheet, filter, col, ctx));
      buttons.push(
        <div
          key={`${String(row)}:${String(sheetCol)}`}
          style={{
            position: 'absolute',
            left: rect.left + rect.width - SIZE - INSET,
            top: rect.top + rect.height - SIZE - INSET,
            pointerEvents: 'auto',
          }}
        >
          <FilterButton
            state={state}
            open={open?.col === col && open.table === table}
            onOpen={(button) => {
              const box = button.getBoundingClientRect();
              const at = { col, x: box.left, y: box.bottom + 2 };
              store
                .getState()
                .openDialog(
                  FILTER_MENU,
                  JSON.stringify(table === undefined ? at : { ...at, table }),
                );
            }}
          />
        </div>,
      );
    }
  }
  return <>{buttons}</>;
}
