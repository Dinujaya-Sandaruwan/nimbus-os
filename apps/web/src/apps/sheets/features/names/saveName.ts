import type { DefinedName } from '../../shared/model/workbook';
import type { SheetsStore } from '../../shared/store/store';

/**
 * Saves a name as the dialog left it: a new one is defined; an edited one
 * renamed first, so formulas using it follow, then given its new formula
 * and comment. All one step to undo.
 */
export function saveName(store: SheetsStore, entry: DefinedName, editing?: DefinedName): void {
  store.getState().transact(editing ? 'Edit Name' : 'Define Name', (tx) => {
    if (editing && editing.name !== entry.name)
      tx.structure((engine) => engine.renameName(editing.name, editing.scope, entry.name));
    tx.defineName(entry);
  });
}
