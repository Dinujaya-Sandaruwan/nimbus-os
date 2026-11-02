import { useEffect } from 'react';

import type { Changes } from '../../shared/engine/engine';
import { intersect, type CellRef, type RangeRef } from '../../shared/model/address';
import { lockIn } from '../../shared/model/protection';
import { sayProtected } from '../../shared/store/guard';
import { useSheetsStore, type SheetsStore } from '../../shared/store/store';
import { sheetOf, touchChanges } from '../../shared/store/tx';

import { readCell } from './commands';
import { INPUT_NOT_VALID, tableOf, tableResults } from './dataTable';
import { engineHost } from './host';

export const DATA_TABLE = 'dataTable';

/** An input cell box: blank for none, else one cell of the sheet. */
function readInput(store: SheetsStore, sheetId: number, text: string): CellRef | null | undefined {
  if (text.trim() === '') return undefined;
  const cell = readCell(store.getState(), sheetId, text);
  return typeof cell === 'string' ? null : { row: cell.row, col: cell.col };
}

/**
 * Data Table's OK: makes `selection` a data table with the input cells
 * typed, filling its results in as one undoable step. A table it
 * overlaps gives way. Otherwise Excel's reason it can't, or '' once it has
 * told the user the cells are locked.
 */
export function createDataTable(
  store: SheetsStore,
  selection: RangeRef,
  rowText: string,
  colText: string,
): string | undefined {
  const state = store.getState();
  const sheetId = state.activeSheet;
  const rowInput = readInput(store, sheetId, rowText);
  const colInput = readInput(store, sheetId, colText);
  if (rowInput === null || colInput === null) return INPUT_NOT_VALID;
  const table = tableOf(selection, rowInput, colInput);
  if (typeof table === 'string') return table;
  const sheet = sheetOf(state.engine.workbook, sheetId);
  const lock = lockIn(sheet, state.engine.workbook.styles, [table.range]);
  if (lock) {
    sayProtected(state, lock);
    return '';
  }
  const results = tableResults(engineHost(state.engine), sheetId, table);
  const others = (sheet.dataTables ?? []).filter((each) => !intersect(each.range, selection));
  state.transact('Data Table', (tx) => {
    tx.updateSheet(sheetId, { dataTables: [...others, table] });
    results.forEach((line, i) =>
      line.forEach((value, j) =>
        tx.setCell(sheetId, table.range.top + i, table.range.left + j, value),
      ),
    );
  });
  return undefined;
}

/**
 * Works every data table out again, writing the results that changed
 * straight into the engine (as Excel's TABLE() recalculates, outside
 * Undo). True when any did.
 */
export function refreshDataTables(store: SheetsStore): boolean {
  const state = store.getState();
  const { engine } = state;
  const changes: Changes[] = [];
  for (const sheet of engine.workbook.sheets) {
    for (const table of sheet.dataTables ?? []) {
      const results = tableResults(engineHost(engine), sheet.id, table);
      results.forEach((line, i) =>
        line.forEach((value, j) => {
          const [row, col] = [table.range.top + i, table.range.left + j];
          if (
            engine.getFormula(sheet.id, row, col) === undefined &&
            engine.getValue(sheet.id, row, col) === value
          )
            return;
          changes.push(engine.setCell(sheet.id, row, col, value));
        }),
      );
    }
  }
  if (changes.length === 0) return false;
  for (const each of changes) touchChanges(state.revisions, each);
  state.set({ revision: store.getState().revision + 1 });
  return true;
}

/**
 * Keeps data tables up to date: after any change to a workbook that has
 * them, they are worked out again once the change is done.
 */
export function useDataTables(): void {
  const store = useSheetsStore();
  useEffect(() => {
    let queued = false;
    return store.subscribe((state, previous) => {
      if (queued || state.revision === previous.revision) return;
      if (!state.engine.workbook.sheets.some((sheet) => sheet.dataTables?.length)) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        refreshDataTables(store);
      });
    });
  }, [store]);
}
