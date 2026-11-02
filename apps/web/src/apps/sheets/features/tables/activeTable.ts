import { tableAt } from '../../shared/model/table';
import { activeSheetOf, useSheets } from '../../shared/store/store';

/** The table at the active cell, if any. */
export function useActiveTable() {
  return useSheets((state) => {
    const { row, col } = state.selection.active;
    return tableAt(activeSheetOf(state).tables, row, col);
  });
}
