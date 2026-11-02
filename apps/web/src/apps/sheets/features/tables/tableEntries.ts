import { useEffect } from 'react';

import { getCell } from '../../shared/model/cells';
import { tableAt } from '../../shared/model/table';
import type { EntryFollower } from '../../shared/store/edit';
import { useSheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { planCalculatedColumn } from './calculated';
import { applyTableEdit } from './designCommands';
import { planAutoExpand } from './expand';
import { typedTotals } from './totals';

/**
 * What tables do once something is typed, each its own undoable step as
 * in Excel: a formula in a data cell fills its column as a calculated
 * column, a total row cell keeps what was typed as the column's total,
 * and an entry just below or right of a table grows it (AutoExpansion).
 */
export const tableEntries: EntryFollower = (store, { sheetId, row, col, text }) => {
  const sheet = sheetOf(store.getState().engine.workbook, sheetId);
  const formula = text.startsWith('=');
  let table = tableAt(sheet.tables, row, col);
  if (!table) {
    const value = formula ? undefined : getCell(sheet, row, col)?.value;
    const grown = planAutoExpand(sheet, row, col, value ?? undefined);
    if (!grown) return;
    applyTableEdit(store, 'AutoExpansion', grown.table, grown);
    // A formula the table took in may go on to fill its new column.
    if (!formula) return;
    table = tableAt(sheet.tables, row, col);
    if (!table) return;
  }
  if (table.totalsRow && row === table.range.bottom) {
    const input = formula ? { formula: text.slice(1) } : (getCell(sheet, row, col)?.value ?? null);
    const next = typedTotals(table, col - table.range.left, input);
    applyTableEdit(store, 'Total Row', table, { table: next, cells: [] });
    return;
  }
  if (!formula) return;
  const plan = planCalculatedColumn(sheet, table, row, col, text);
  if (!plan || plan.table === table) return;
  const cells = plan.cells.filter((cell) => cell.row !== row);
  applyTableEdit(store, 'Calculated Column', table, { ...plan, cells });
};

/** Has tables follow up entries typed in or beside them while the grid is up. */
export function useTableEntries(): void {
  const store = useSheetsStore();
  useEffect(() => {
    const { entryFollowers, set } = store.getState();
    set({ entryFollowers: [...entryFollowers, tableEntries] });
    return () => {
      const state = store.getState();
      state.set({ entryFollowers: state.entryFollowers.filter((each) => each !== tableEntries) });
    };
  }, [store]);
}
