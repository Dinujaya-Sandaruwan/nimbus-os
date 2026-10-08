import type { PaneGeometry } from '../../shared/grid/contracts';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { filterButtonState } from './buttonState';
import { FilterButton } from './FilterButton';
import { FILTER_MENU, columnName, columnOf, filterContextOf } from './filterCommands';

const SIZE = 16;
const INSET = 2;

/**
 * The AutoFilter's drop-down buttons, each in the bottom-right corner of
 * its header cell; pressing one opens the column's drop-down under it. A
 * GridOverlay: the app hands it to the grid.
 */
export function FilterButtons({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const filter = pane.sheet.autoFilter;
  // Header text and the filter's criteria change with the workbook.
  useSheets((state) => state.revision);
  const openCol = useSheets((state) =>
    state.dialog === FILTER_MENU ? columnOf(state.dialogTarget) : null,
  );
  if (!filter) return null;
  const { range } = filter;
  const row = range.top;
  if (row < pane.rows.first || row > pane.rows.last || pane.sheet.hiddenRows.has(row)) return null;
  const ctx = filterContextOf(store);
  const buttons = [];
  for (let sheetCol = range.left; sheetCol <= range.right; sheetCol++) {
    if (sheetCol < pane.cols.first || sheetCol > pane.cols.last) continue;
    if (pane.sheet.hiddenCols.has(sheetCol)) continue;
    const col = sheetCol - range.left;
    if (filter.columns.some((column) => column.col === col && column.hiddenButton)) continue;
    const rect = pane.rect({ top: row, left: sheetCol, bottom: row, right: sheetCol });
    const state = filterButtonState(filter, col, columnName(pane.sheet, filter, col, ctx));
    buttons.push(
      <div
        key={sheetCol}
        style={{
          position: 'absolute',
          left: rect.left + rect.width - SIZE - INSET,
          top: rect.top + rect.height - SIZE - INSET,
          pointerEvents: 'auto',
        }}
      >
        <FilterButton
          state={state}
          open={openCol === col}
          onOpen={(button) => {
            const box = button.getBoundingClientRect();
            store
              .getState()
              .openDialog(FILTER_MENU, JSON.stringify({ col, x: box.left, y: box.bottom + 2 }));
          }}
        />
      </div>,
    );
  }
  return <>{buttons}</>;
}
