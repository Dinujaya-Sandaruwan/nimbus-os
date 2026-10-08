import { useEffect } from 'react';

import type { Shifter } from '../../shared/store/shifting';
import { useSheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { shiftTables } from './shift';

/**
 * Tables' part in Insert and Delete: refusing to shift some of a table's
 * cells, and moving, growing and shrinking tables with the rows and
 * columns, writing calculated formulas and new column headers after.
 */
export const tableShifter: Shifter = {
  problem: (sheet, edit) => {
    const result = shiftTables(sheet.tables ?? [], edit);
    return 'error' in result ? result.error : null;
  },
  prepare: (sheet, edit) => {
    if (!sheet.tables?.length) return {};
    const result = shiftTables(sheet.tables, edit);
    if ('error' in result) return {};
    return {
      engine: (engine) => {
        sheetOf(engine.workbook, edit.sheetId).tables = result.tables;
        engine.tablesChanged();
      },
      tx: (tx) => {
        for (const { row, col, input } of result.cells) tx.setCell(edit.sheetId, row, col, input);
      },
    };
  },
};

/** Puts tables in the store's shifters while the grid shows. */
export function useTableShifts(): void {
  const store = useSheetsStore();
  useEffect(() => {
    const { shifters, set } = store.getState();
    set({ shifters: [...shifters, tableShifter] });
    return () => {
      const state = store.getState();
      state.set({ shifters: state.shifters.filter((each) => each !== tableShifter) });
    };
  }, [store]);
}
